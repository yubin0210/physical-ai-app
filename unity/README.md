# Unity 재생 어댑터

1. Unity 프로젝트의 Package Manager에서 로컬 패키지 추가를 선택하고 이 디렉터리의 `package.json`을 엽니다.
2. 빈 3D 장면에 빈 GameObject를 만들고 DeliveryReplay를 추가합니다.
3. 기록이 들어 있는 프로젝트 JSON을 Assets에 놓고 Project File에 할당합니다. 예시는 `research/example.json`입니다.
4. Run Index를 고른 뒤 Play를 누릅니다. 0은 파일의 첫 기록입니다. 기존 카메라와 조명을 쓰려면 Create Camera를 끕니다.

이 패키지는 기본 도형으로 격자와 로봇을 구성하는 재생 전용 어댑터입니다. 선택한 주행의 비용, 회전, 충돌과 배송 결과를 검증합니다. 웹의 메시와 물리 엔진은 포함하지 않습니다. 로컬에서 직접 만든 파일 또는 웹과 Python에서 검증한 파일을 사용하세요.
