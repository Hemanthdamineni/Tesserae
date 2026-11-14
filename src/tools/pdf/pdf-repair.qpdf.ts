import wasmUrl from '@jspawn/qpdf-wasm/qpdf.wasm?url';
import {
  createRepairEngine,
  withStderrCapture,
  type RepairEngine,
  type QpdfLog,
} from './pdf-repair.core';

let pending: Promise<RepairEngine> | undefined;

export function loadRepairEngine(): Promise<RepairEngine> {
  pending ??= (async () => {
    const log: QpdfLog = { stderr: [] };
    const module = await withStderrCapture(log, async () => {
      const { default: init } = await import('@jspawn/qpdf-wasm/qpdf.js');
      return init({
        noInitialRun: true,
        locateFile: (file: string) => (file === 'qpdf.wasm' ? wasmUrl : file),
      });
    });
    return createRepairEngine(module, log);
  })().catch((error: unknown) => {
    pending = undefined;
    throw error;
  });
  return pending;
}
