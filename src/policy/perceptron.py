# 시범을 보고 방향을 구분하는 퍼셉트론
PENALTY = 0  # 재방문 점수 차감


def features(o):
    goal = [-o.dz, o.dx, o.dz, -o.dx]
    return ([1, int(o.cargo)] + goal
            + [int(g > 0) * 4 for g in goal]
            + [int(r < 2) * 6 for r in o.ranges])


def predict(obs, model, memory=None):
    x = features(obs)
    w = model["weights"]
    def score(d):
        value = sum(a*b for a, b in zip(w[d], x))
        if memory is None:
            return value
        if obs.ranges[d] < 2:
            return -1e12
        dest = obs.cell + [-11, 1, 11, -1][d]
        return value - PENALTY * memory.get(dest, 0)
    return max(range(4), key=score)


def act(obs, model, memory):
    cell = obs.cell
    memory[cell] = memory.get(cell, 0) + 1
    return predict(obs, model, memory)


def train(model, samples, epoch):
    import random
    if epoch == 1:
        model["weights"] = [[0]*14 for _ in range(4)]
    w = model["weights"]
    demos = [s for s in samples if s.expert]
    random.shuffle(demos)
    errors = 0
    for s in demos:
        guess = predict(s.state, model)
        if guess == s.action:
            continue
        errors += 1
        for i, v in enumerate(features(s.state)):
            w[s.action][i] += v
            w[guess][i] -= v
    print(epoch, "회차 · 오답", errors)
    return errors / len(demos)
