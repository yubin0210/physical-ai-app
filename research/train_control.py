"""Train a waypoint tracker on demonstrations collected through Gymnasium."""
import argparse
import json
from pathlib import Path

import numpy as np
import torch
from torch import nn

from robolab_env import FEATURES, RoboLabEnv


def expert(obs):
    distance, error = float(obs[0]) * 3, float(obs[1]) * 180
    speed = min(3, 2.5 * distance) * max(0, 1 - abs(error) / 30)
    return np.array([speed / 3, max(-1, min(1, error / 30))], dtype=np.float32)


def collect(env, episodes, seed):
    states, actions = [], []
    for i in range(episodes):
        obs, _ = env.reset(seed=seed + i)
        while True:
            action = expert(obs)
            states.append(obs)
            actions.append(action)
            obs, _, terminated, truncated, _ = env.step(action)
            if terminated or truncated:
                break
    return torch.from_numpy(np.stack(states)), torch.from_numpy(np.stack(actions))


def export_model(model, path, name="PyTorch MLP"):
    layers = []
    if not isinstance(model, nn.Sequential) or len(model) not in (1, 3, 5, 7):
        raise ValueError("Expected 1-4 linear layers separated by tanh")
    width = len(FEATURES)
    for i, layer in enumerate(model):
        if i % 2 == 0:
            if (not isinstance(layer, nn.Linear) or layer.bias is None or
                    layer.in_features != width or not 1 <= layer.out_features <= 128):
                raise ValueError("Invalid linear layer")
            width = layer.out_features
            layers.append(dict(weight=layer.weight.detach().cpu().tolist(),
                               bias=layer.bias.detach().cpu().tolist()))
        elif not isinstance(layer, nn.Tanh):
            raise ValueError("Hidden layers must use tanh")
    if width != 2:
        raise ValueError("Expected speed and turn outputs")
    net = dict(format="robolab.control.v1", name=name, features=FEATURES, layers=layers)
    Path(path).write_text(json.dumps(net, allow_nan=False, separators=(",", ":")), encoding="utf-8")


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--rig", help="Optional robot and map JSON exported by the web app")
    parser.add_argument("--output", default="controller.json")
    parser.add_argument("--seed", default=42, type=int)
    parser.add_argument("--episodes", default=20, type=int)
    parser.add_argument("--epochs", default=100, type=int)
    args = parser.parse_args()
    if args.episodes < 1 or args.epochs < 1:
        parser.error("episodes and epochs must be positive")
    torch.manual_seed(args.seed)
    torch.set_num_threads(1)
    with RoboLabEnv(args.rig, random_maps=True) as env:
        x, y = collect(env, args.episodes, args.seed)
    print(f"{len(x)} demonstration steps")
    model = nn.Sequential(nn.Linear(7, 32), nn.Tanh(), nn.Linear(32, 32), nn.Tanh(), nn.Linear(32, 2))
    optimizer = torch.optim.Adam(model.parameters(), lr=0.004)
    for epoch in range(args.epochs):
        for ids in torch.randperm(len(x)).split(128):
            loss = nn.functional.mse_loss(model(x[ids]), y[ids])
            optimizer.zero_grad()
            loss.backward()
            optimizer.step()
        if (epoch + 1) % 20 == 0 or epoch + 1 == args.epochs:
            with torch.no_grad():
                print(f"epoch {epoch+1}: MSE {nn.functional.mse_loss(model(x), y).item():.6f}")
    model.eval()
    export_model(model, args.output)
    with RoboLabEnv(args.rig) as env, torch.no_grad():
        obs, _ = env.reset(seed=args.seed)
        while True:
            command = model(torch.from_numpy(obs)).clamp(-1, 1).numpy()
            obs, _, done, truncated, info = env.step(command)
            if done or truncated:
                print("evaluation:", info)
                break


if __name__ == "__main__":
    main()
