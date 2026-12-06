import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import { ApiRequestError } from '../lib/http'
import { clearAppUpdateSafetySignal, setAppUpdateSafetySignal } from '../lib/app-update-safety'
import { CanonicalBootstrapCard } from '../components/CanonicalBootstrapCard'
import { applyImports, previewImports, type ImportApply, type ImportItem, type ImportPreview } from '../lib/import-api'
import { defaultLearningSearch } from '../lib/learning-search'

function mergeFiles(current: File[], incoming: File[]) {
  const seen = new Set(current.map((file) => `${file.name}:${file.size}:${file.lastModified}`))
  return [...current, ...incoming.filter((file) => !seen.has(`${file.name}:${file.size}:${file.lastModified}`))]
}

function ItemRow({ item }: { item: ImportItem }) {
  return (
    <details className="import-item">
      <summary><span>{item.classification}</span><strong>{item.contentKey ?? item.fileName}</strong><small>{item.kind ?? 'FILE'} · 항목 {item.itemIndex + 1}</small></summary>
      {item.reason && <p className="error-text">{item.reason}</p>}
      {item.errors.map((error) => <p key={`${error.path}-${error.message}`} className="error-text">{error.path}: {error.message}</p>)}
      {item.diffs.length > 0 && <div className="import-diffs">{item.diffs.map((diff) => <div key={diff.field}><strong>{diff.field}</strong><span>{diff.before ?? '∅'} → {diff.after ?? '∅'}</span></div>)}</div>}
    </details>
  )
}

function Summary({ totals }: { totals: { created: number; updated: number; unchanged: number; skipped: number; errors?: number; failed?: number } }) {
  const entries = [
    ['새로 생성', totals.created],
    ['수정', totals.updated],
    ['변경 없음', totals.unchanged],
    ['건너뜀', totals.skipped],
    [totals.errors === undefined ? '실패' : '오류', totals.errors ?? totals.failed ?? 0],
  ] as const

  return (
    <div className="import-summary" aria-label="가져오기 변경 요약">
      {entries.map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}
    </div>
  )
}

function WorkflowSteps({ current }: { current: number }) {
  const steps = ['파일 선택', '미리보기', '차이·검증', '확인', '결과']
  return (
    <ol className="import-workflow" aria-label="콘텐츠 가져오기 단계">
      {steps.map((label, index) => {
        const step = index + 1
        return (
          <li className={`import-step ${step === current ? 'current' : step < current ? 'done' : ''}`} key={label} aria-current={step === current ? 'step' : undefined}>
            <span className="import-step-index" aria-hidden="true">{step < current ? '✓' : step}</span>
            <strong>{label}</strong>
          </li>
        )
      })}
    </ol>
  )
}

export function ImportPage() {
  const queryClient = useQueryClient()
  const [files, setFiles] = useState<File[]>([])
  const [preview, setPreview] = useState<ImportPreview | null>(null)
  const [result, setResult] = useState<ImportApply | null>(null)
  const [pending, setPending] = useState(false)
  const [dragging, setDragging] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  const choose = (selected: File[]) => {
    const supported = selected.filter((file) => /\.(md|json)$/i.test(file.name))
    if (supported.length < selected.length) {
      setMessage('지원되는 형식(.md, .json) 파일만 추가했습니다.')
    } else {
      setMessage(null)
    }
    if (supported.length === 0) return
    setFiles((current) => mergeFiles(current, supported))
    setPreview(null)
    setResult(null)
  }

  const runPreview = async () => {
    if (files.length === 0) return
    setPending(true)
    setMessage(null)
    setResult(null)
    try {
      setPreview(await previewImports(files))
    } catch {
      setMessage('미리보기 요청에 실패했습니다. 파일과 서버 상태를 확인하세요.')
    } finally {
      setPending(false)
    }
  }

  const runApply = async () => {
    if (!preview?.canApply) return
    const updateSignalKey = 'import:apply'
    setAppUpdateSafetySignal(updateSignalKey, { importApplying: 1 })
    setPending(true)
    setMessage(null)
    try {
      setResult(await applyImports(files, preview.previewDigest))
      setPreview(null)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['learning-areas'] }),
        queryClient.invalidateQueries({ queryKey: ['learning-area'] }),
        queryClient.invalidateQueries({ queryKey: ['learning-area-understanding'] }),
        queryClient.invalidateQueries({ queryKey: ['concepts'] }),
        queryClient.invalidateQueries({ queryKey: ['concept'] }),
        queryClient.invalidateQueries({ queryKey: ['concept-understanding'] }),
        queryClient.invalidateQueries({ queryKey: ['public'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['search-status'] }),
        queryClient.invalidateQueries({ queryKey: ['search-filter-options'] }),
        queryClient.invalidateQueries({ queryKey: ['canonical-bootstrap-status'] }),
      ])
    } catch (error) {
      if (error instanceof ApiRequestError && error.status === 409) {
        setPreview(null)
        setMessage('미리보기가 오래되었습니다. 현재 상태를 다시 확인하세요.')
      } else {
        setMessage('콘텐츠 가져오기에 실패했습니다. 다시 시도하세요.')
      }
    } finally {
      clearAppUpdateSafetySignal(updateSignalKey)
      setPending(false)
    }
  }

  const currentStep = result ? 5 : preview ? (preview.canApply ? 4 : 3) : files.length > 0 ? 2 : 1

  return (
    <section className="page-section import-page">
      <div className="page-heading">
        <div>
          <p className="eyebrow">콘텐츠 관리</p>
          <h1>콘텐츠 가져오기</h1>
          <p className="lead">Markdown과 JSON을 검증한 뒤 개념과 문제를 안전하게 반영합니다.</p>
        </div>
      </div>

      <CanonicalBootstrapCard />
      <details className="import-format-guide">
        <summary>파일 형식 예시</summary>
        <p><code>contentKey</code>가 같은 개념이나 문제는 미리보기에서 기존 항목과 비교됩니다. 아래 주제·개념 키는 실제 학습 콘텐츠의 키로 바꾸세요.</p>
        <div className="import-example-grid">
          <div><h2>개념 Markdown</h2><pre>{[
            '---', 'kind: concept', 'contentKey: sample-concept', 'topicContentKey: existing-topic',
            'slug: sample-concept', 'title: 예시 개념', 'level: 1', '---', '', '여기에 개념 설명을 작성합니다.',
          ].join('\n')}</pre></div>
          <div><h2>문제 JSON</h2><pre>{JSON.stringify({
            kind: 'question', contentKey: 'sample-question', conceptKeys: ['sample-concept'],
            questionType: 'SHORT_ANSWER', difficulty: 'LEVEL_1',
            promptMarkdown: 'TCP는 어떤 전송 모델을 사용하나요?', acceptedAnswers: ['바이트 스트림'],
          }, null, 2)}</pre></div>
        </div>
      </details>
      <WorkflowSteps current={currentStep} />

      <label
        className={`import-dropzone${dragging ? ' dragging' : ''}`}
        onDragOver={(event) => { event.preventDefault(); setDragging(true) }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => { event.preventDefault(); setDragging(false); choose(Array.from(event.dataTransfer.files)) }}
      >
        <strong>파일을 끌어 놓거나 선택하세요</strong>
        <span>.md / .json · 여러 파일 가능</span>
        <span className="import-file-picker-trigger" aria-hidden="true">파일 선택</span>
        <input
          className="import-file-input"
          type="file"
          accept=".md,.json"
          multiple
          aria-label="파일 선택"
          onChange={(event) => {
            choose(Array.from(event.target.files ?? []))
            event.target.value = ''
          }}
        />
      </label>

      {files.length > 0 && (
        <section className="import-stage import-files" aria-labelledby="selected-files-heading">
          <div className="section-heading">
            <div><p className="eyebrow">선택한 입력</p><h2 id="selected-files-heading">파일 {files.length}개</h2></div>
            <button className="secondary-button" type="button" onClick={() => { setFiles([]); setPreview(null); setResult(null) }}>전체 지우기</button>
          </div>
          {files.map((file) => <div className="import-file" key={`${file.name}:${file.lastModified}`}><span>{file.name}</span><small>{Math.ceil(file.size / 1024)} KB</small><button type="button" aria-label={`${file.name} 제거`} onClick={() => { setFiles((current) => current.filter((candidate) => candidate !== file)); setPreview(null) }}>제거</button></div>)}
          <button className="primary-button" type="button" disabled={pending} onClick={() => void runPreview()}>{pending ? '검증 중…' : '미리보기'}</button>
        </section>
      )}

      {message && <div className="state-card error-text" role="alert">{message}<button className="secondary-button" type="button" disabled={pending || files.length === 0} onClick={() => void runPreview()}>다시 미리보기</button></div>}

      {preview && (
        <section className="import-stage import-result" aria-labelledby="preview-heading">
          <div className="section-heading"><div><p className="eyebrow">미리보기 · 검증</p><h2 id="preview-heading">변경 내용 확인</h2></div><span className={`chip ${preview.canApply ? 'state-active' : 'ai-state-failed'}`}>{preview.canApply ? '반영 가능' : '오류로 중단'}</span></div>
          <Summary totals={preview.totals} />
          <div className="import-items">{preview.items.map((item) => <ItemRow key={`${item.fileName}:${item.itemIndex}`} item={item} />)}</div>
          <div className="import-confirm"><p className="helper-text">{preview.canApply ? '변경 내용을 확인한 뒤 콘텐츠 반영을 실행하세요.' : '오류를 해결한 뒤 다시 미리보기해야 콘텐츠를 반영할 수 있습니다.'}</p><button className="primary-button" type="button" disabled={!preview.canApply || pending} onClick={() => void runApply()}>{pending ? '반영 중…' : '콘텐츠 반영'}</button></div>
        </section>
      )}

      {result && (
        <section className="import-stage import-result" aria-labelledby="import-complete-heading">
          <div className="section-heading"><div><p className="eyebrow">완료</p><h2 id="import-complete-heading">가져오기 완료</h2></div><span className="chip state-active">저장됨</span></div>
          <Summary totals={result.totals} />
          <p>기본 학습 콘텐츠가 저장되었습니다. 같은 파일을 다시 미리보기하면 변경 없음으로 표시됩니다.</p>
          <div className="chip-row">
            <Link className="primary-button" to="/learning" search={defaultLearningSearch}>학습 영역 보기</Link>
            <button className="secondary-button" type="button" onClick={() => { setFiles([]); setPreview(null); setResult(null); setMessage(null) }}>새 파일 가져오기</button>
          </div>
        </section>
      )}
    </section>
  )
}
