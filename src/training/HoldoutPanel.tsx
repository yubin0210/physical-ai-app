import { useEffect, useMemo, useState } from 'react'
import { Download } from 'lucide-react'
import type { World } from '../platform/delivery'
import type { Robot } from './arena'
import { download, type Model } from './store'
import { holdout, validate, validationCsv, type Row } from './validation'
export function Validation({
  base,
  robot,
  worlds,
  models,
  canExport,
}: {
  base: World
  robot: Robot
  worlds: World[]
  models: Model[]
  canExport: () => boolean
}) {
  const [rows, setRows] = useState<Row[]>([])
  const maps = useMemo(() => holdout(base, worlds, models), [base, worlds, models])
  const complete = rows.length === maps.length
  useEffect(() => {
    if (complete) return
    const timer = setTimeout(() => {
      const result = validate(maps[rows.length], robot, models)
      setRows([...rows, result])
    }, 15)
    return () => clearTimeout(timer)
  }, [maps, rows, models, robot, complete])
  return (
    <>
      <p>
        현재 로봇으로 각 조건을 한 번씩 주행합니다. 보유 지도와 선택한 지도의 반전·회전 버전 중 비교
        대상이 훈련에 사용한 배치와 중복 지도를 제외합니다.
      </p>
      {!maps.length ? (
        <p>공통 검증 지도가 없어요. 캠퍼스에서 새 지도를 만들어 보세요.</p>
      ) : (
        <>
          <div className="line10">
            <b>
              {complete ? '검증 완료' : '검증 중'} · {rows.length} / {maps.length}개 지도
            </b>
            <button
              disabled={!complete}
              onClick={() => {
                if (canExport()) download(validationCsv(rows, models), 'validation.csv')
              }}
            >
              <Download />
              검증 CSV
            </button>
          </div>
          {models.map((m, i) => {
            const results = rows.map((r) => r.tests[i])
            const wins = results.filter((t) => t.success)
            const collisions = results.filter((t) => t.collision).length
            const time = wins.length
              ? (wins.reduce((s, t) => s + t.seconds, 0) / wins.length).toFixed(1) + ' s'
              : '—'
            return (
              <details className="validation10" key={i}>
                <summary>
                  {m.name}　
                  {rows.length ? ((wins.length / rows.length) * 100).toFixed(1) + '%' : '—'}
                  <small>
                    배송 {wins.length}회 · 충돌 {collisions}회 · 성공 시 평균 {time}
                  </small>
                </summary>
                {rows.map(({ world, tests }, j) => (
                  <div key={j} className="line10">
                    <span>{world.name}</span>
                    <span>
                      {tests[i].success ? '성공' : tests[i].collision ? '충돌' : '미완료'}　
                      {tests[i].seconds.toFixed(1)} s
                    </span>
                  </div>
                ))}
              </details>
            )
          })}
          <small>
            모델을 눌러 지도별 결과를 확인하세요. 반전·회전한 지도는 기존 지형의 변형이므로 실제
            환경에서의 성공률과는 차이가 있습니다.
          </small>
        </>
      )}
    </>
  )
}
