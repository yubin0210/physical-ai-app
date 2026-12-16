# 시범 경로의 각 지점에서 네 방향을 시도한 기록
# key에 목표까지의 차이도 포함합니다.
def key(o):
    return f"{o.cell},{o.cargo},{o.dx},{o.dz}"


def train(model, samples, epoch):
    alpha, gamma = 0.5, 0.96
    error = 0
    for s in reversed(samples):
        row = model.setdefault(key(s.state), [0]*4)
        future = model.get(key(s.next), [0]*4)
        target = s.reward
        if not s.done:
            target += gamma * max(future)
        delta = target - row[s.action]
        row[s.action] += alpha * delta
        error += abs(delta)
    return error / len(samples)


def act(obs, model, memory):
    row = model.get(key(obs))
    if row is not None:
        return max(range(4), key=row.__getitem__)
    # 처음 보는 상태에서는 열린 방향을 우선합니다.
    return max(range(4), key=obs.ranges.__getitem__)
