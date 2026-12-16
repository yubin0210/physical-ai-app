# 학습 없이 방문 횟수를 기억하는 주행 규칙
# 북, 동, 남, 서 순서로 후보를 비교합니다.
def act(obs, model, memory):
    cell = obs.cell
    memory[cell] = memory.get(cell, 0) + 1
    goal = [-obs.dz, obs.dx, obs.dz, -obs.dx]
    step = [-11, 1, 11, -1]

    def score(d):
        if obs.ranges[d] < 2:
            return -10000
        seen = memory.get(cell + step[d], 0)
        return goal[d] - 12 * seen

    return max(range(4), key=score)
