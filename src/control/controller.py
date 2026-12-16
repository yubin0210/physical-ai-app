# 경유점까지 남은 거리와 각도 오차를 사용합니다.
def control(obs, memory):
    turn = 5.0 * obs.error
    speed = min(2.6, 2.2 * obs.distance)

    # 회전 중에는 직진 속도를 낮춥니다.
    alignment = max(0, 1 - abs(obs.error) / 35)
    speed *= alignment

    if obs.tick % 50 == 0:
        print(f"{obs.time:.1f}s  오차 {obs.error:+.1f}°")
    return speed, turn
