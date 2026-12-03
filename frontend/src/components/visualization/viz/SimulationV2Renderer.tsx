import type { SimulationV2 } from './contracts/v2'
import { CheckpointCard } from './CheckpointCard'
import { CpuSchedulingRenderer } from './renderers/CpuSchedulingRenderer'
import { TwosComplementRenderer } from './renderers/TwosComplementRenderer'
import { DpTableRenderer } from './renderers/DpTableRenderer'
import { IsolationLevelsRenderer } from './renderers/IsolationLevelsRenderer'

export function SimulationV2Renderer({ data }: { data: SimulationV2 }) {
  const renderSimulation = () => {
    switch (data.preset) {
      case 'cpu-scheduling':
        return <CpuSchedulingRenderer data={data} />
      case 'twos-complement':
        return <TwosComplementRenderer data={data} />
      case 'dp-table':
        return <DpTableRenderer data={data} />
      case 'isolation-levels':
        return <IsolationLevelsRenderer data={data} />
    }
  }

  return (
    <div className="sim-v2-shell" data-sim-family={data.family} data-sim-preset={data.preset}>
      {renderSimulation()}
      {data.checkpoint && <CheckpointCard checkpoint={data.checkpoint} />}
    </div>
  )
}
