import { useState } from 'react'
import type { SimulationCheckpoint } from './contracts/v2'

/** 도식 아래에서 학습자가 먼저 예측하고 답을 확인하는 비저장 마이크로 체크포인트이다. */
export function CheckpointCard({ checkpoint }: { checkpoint: SimulationCheckpoint }) {
  const [revealed, setRevealed] = useState(false)

  return (
    <div className="viz-checkpoint" role="region" aria-label="이해 확인 체크포인트">
      <div className="viz-checkpoint-head">
        <span className="eyebrow">예측해 보기</span>
        <button
          className="secondary-button"
          type="button"
          aria-expanded={revealed}
          onClick={() => setRevealed((open) => !open)}
        >
          {revealed ? '답 숨기기' : '예측 후 답 확인'}
        </button>
      </div>
      <p className="viz-checkpoint-prompt">{checkpoint.prompt}</p>
      {revealed && (
        <p className="viz-checkpoint-answer" role="status">
          <strong>확인:</strong> {checkpoint.answer}
        </p>
      )}
    </div>
  )
}
