# RoboLab V14 외부 학습 키트

Node.js 24 이상과 Python 3.12를 권장합니다. 압축을 풀고 RoboLab-ML 폴더에서 실행하세요. 파이썬 패키지는 설치 시 네트워크가 필요합니다. 시뮬레이션은 로컬 Node.js 하위 프로세스와 표준 입출력으로 통신합니다.

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r research/requirements.txt
.venv/bin/python research/train_control.py --output controller.json
```

Windows에서는 .venv/bin/python 대신 .venv\\Scripts\\python.exe를 사용하세요. 웹의 **연속 제어 → 외부 학습 → 로봇·지도 JSON**을 이 폴더에 rig.json으로 내려받았다면 다음처럼 실행합니다.

```sh
.venv/bin/python research/train_control.py --rig rig.json --output controller.json
```

학습에는 지정한 차체와 무작위 지도를 사용하고 마지막에 지정한 지도로 평가합니다. 출력한 controller.json을 웹의 **모델 불러오기**에서 선택하세요. 같은 로봇과 지도를 선택하면 경로를 비교할 수 있습니다. 테스트한 환경은 Node.js 26, Python 3.12, Gymnasium 1.2.3, NumPy 1.26.4, PyTorch 2.10 CPU입니다.

## Gymnasium

키트 루트에서 다음 코드를 실행하면 로봇 속도와 회전 명령을 매 0.1초마다 바꿀 수 있습니다.

```python
from research.robolab_env import RoboLabEnv
with RoboLabEnv(random_maps=True) as env:
    obs, info = env.reset(seed=42)
    while True:
        action = env.action_space.sample()
        obs, reward, terminated, truncated, info = env.step(action)
        if terminated or truncated:
            break
```

관측 벡터의 순서는 다음 경유점 거리/3, 각도 오차/180, 현재 속도/3, 좌·정면·우측 거리/24, 화물 보유 여부입니다. 각 값은 -1~1로 제한됩니다. 경유점은 전체 지도를 아는 경로 탐색기가 생성합니다. 행동 두 값은 -1~1 범위이며 목표 속도 3 m/s와 회전 속도 180 °/s에 각각 곱합니다. 양의 회전은 시계 방향입니다. 브라우저의 Python control 함수는 물리 단위로 반환합니다.

보상은 현재 목표까지 줄어든 거리(m)에서 0.01과 경로 이탈 거리(m)의 0.015배를 빼고 수령 시 5, 배송 시 20을 더합니다. 충돌 시 20을 뺍니다. 첫 충돌이나 배송은 terminated, 2,400회 도달은 truncated입니다. reset의 seed는 random_maps=True일 때 지도 생성을 제어합니다. 탐색 행동은 별도로 시드 설정이 필요합니다.

## 웹으로 가져올 수 있는 모델

robolab.control.v1 JSON은 입력 7개와 출력 2개, 선형층 1~4개, 중간층 너비 최대 128을 지원합니다. 중간층은 tanh, 마지막 출력은 -1~1 클리핑입니다. 예제의 export_model은 이 구조의 torch.nn.Sequential 전용입니다. 별도 관측 정규화나 순환 상태는 지원하지 않습니다. .pt나 pickle 파일은 웹에서 실행하지 않습니다. src/control/torch.json은 예제 학습 결과입니다.
