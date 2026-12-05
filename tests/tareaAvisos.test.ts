import { describe, expect, it, vi } from 'vitest';
import { correrTareaAvisos, type DepsTarea } from '../src/tareaAvisos';

const deps = (p: Partial<DepsTarea> = {}): DepsTarea => ({
  esperarDatos: vi.fn(async () => {}),
  procesar: vi.fn(async () => ({})),
  quedan: vi.fn(() => 0),
  hayNube: vi.fn(() => true),
  haySesion: vi.fn(async () => true),
  subir: vi.fn(async () => {}),
  ...p,
});

describe('correrTareaAvisos', () => {
  it('espera los datos antes de procesar', async () => {
    const orden: string[] = [];
    const d = deps({ esperarDatos: async () => { await Promise.resolve(); orden.push('datos'); }, procesar: async () => { orden.push('procesar'); } });
    await correrTareaAvisos(d);
    expect(orden).toEqual(['datos', 'procesar']);
  });
  it('una sola pasada si la cola queda vacía', async () => {
    const d = deps();
    await correrTareaAvisos(d);
    expect(d.procesar).toHaveBeenCalledTimes(1);
  });
  it('repite mientras queden avisos, hasta maxVueltas', async () => {
    const d = deps({ quedan: vi.fn(() => 2) });
    await correrTareaAvisos(d, 3);
    expect(d.procesar).toHaveBeenCalledTimes(3);
  });
  it('sube solo con nube y sesión', async () => {
    const d = deps();
    await correrTareaAvisos(d);
    expect(d.subir).toHaveBeenCalledTimes(1);
  });
  it('no sube sin sesión', async () => {
    const d = deps({ haySesion: vi.fn(async () => false) });
    await correrTareaAvisos(d);
    expect(d.subir).not.toHaveBeenCalled();
  });
  it('no sube sin nube', async () => {
    const d = deps({ hayNube: vi.fn(() => false) });
    await correrTareaAvisos(d);
    expect(d.subir).not.toHaveBeenCalled();
    expect(d.haySesion).not.toHaveBeenCalled();
  });
  it('nunca rechaza aunque fallen subir, procesar o haySesion', async () => {
    await expect(correrTareaAvisos(deps({ subir: vi.fn(async () => { throw new Error('x'); }) }))).resolves.toBeUndefined();
    await expect(correrTareaAvisos(deps({ procesar: vi.fn(async () => { throw new Error('x'); }) }))).resolves.toBeUndefined();
    await expect(correrTareaAvisos(deps({ haySesion: vi.fn(async () => { throw new Error('x'); }) }))).resolves.toBeUndefined();
  });
  it('si falla procesar igual intenta subir', async () => {
    const d = deps({ procesar: vi.fn(async () => { throw new Error('x'); }) });
    await correrTareaAvisos(d);
    expect(d.subir).toHaveBeenCalledTimes(1);
  });
});
