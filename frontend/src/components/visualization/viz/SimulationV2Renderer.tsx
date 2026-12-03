import type { SimulationV2 } from './contracts/v2'
import { CheckpointCard } from './CheckpointCard'
import { CpuSchedulingRenderer } from './renderers/CpuSchedulingRenderer'
import { TwosComplementRenderer } from './renderers/TwosComplementRenderer'
import { BinaryHexRenderer } from './renderers/BinaryHexRenderer'
import { EndiannessRenderer } from './renderers/EndiannessRenderer'
import { CacheEvictionRenderer } from './renderers/CacheEvictionRenderer'
import { DpTableRenderer } from './renderers/DpTableRenderer'
import { IsolationLevelsRenderer } from './renderers/IsolationLevelsRenderer'
import { SequenceDiagramRenderer } from './renderers/SequenceDiagramRenderer'
import { ArchitectureDiagramRenderer } from './renderers/ArchitectureDiagramRenderer'
import { StateMachineDiagramRenderer } from './renderers/StateMachineDiagramRenderer'
import { FlowDiagramRenderer } from './renderers/FlowDiagramRenderer'
import { MemoryLayoutDiagramRenderer } from './renderers/MemoryLayoutDiagramRenderer'
import { CompareGridDiagramRenderer } from './renderers/CompareGridDiagramRenderer'

export function SimulationV2Renderer({ data }: { data: SimulationV2 }) {
  const renderVisualization = () => {
    switch (data.preset) {
      case 'cpu-scheduling':
        return <CpuSchedulingRenderer data={data} />
      case 'twos-complement':
        return <TwosComplementRenderer data={data} />
      case 'binary-hex':
        return <BinaryHexRenderer data={data} />
      case 'endianness':
        return <EndiannessRenderer data={data} />
      case 'cache-eviction':
        return <CacheEvictionRenderer data={data} />
      case 'dp-table':
        return <DpTableRenderer data={data} />
      case 'isolation-levels':
        return <IsolationLevelsRenderer data={data} />
      case 'sequence':
        return <SequenceDiagramRenderer data={data} />
      case 'architecture':
        return <ArchitectureDiagramRenderer data={data} />
      case 'state-machine':
        return <StateMachineDiagramRenderer data={data} />
      case 'flow':
        return <FlowDiagramRenderer data={data} />
      case 'memory-layout':
        return <MemoryLayoutDiagramRenderer data={data} />
      case 'compare-grid':
        return <CompareGridDiagramRenderer data={data} />
    }
  }

  return (
    <div className="sim-v2-shell" data-sim-family={data.family} data-sim-preset={data.preset}>
      {renderVisualization()}
      {data.checkpoint && <CheckpointCard checkpoint={data.checkpoint} />}
    </div>
  )
}
