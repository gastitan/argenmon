import { defineConfig, type Plugin } from 'vite';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import type { IncomingMessage, ServerResponse } from 'node:http';

const __dirname = dirname(fileURLToPath(import.meta.url));

// ── Mapa vacío para un bioma nuevo: pasto con borde de árboles ─────────────────
function crearMapaVacio(width = 60, height = 30): string {
  const tiles = Array.from({ length: height }, () => Array<string>(width).fill('pasto'));
  const trees: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (y === 0 || y === height - 1 || x === 0 || x === width - 1) trees.push({ x, y });
  return JSON.stringify({ width, height, tiles, trees }, null, 2);
}

// ── Vite plugin ───────────────────────────────────────────────────────────────
function mapEditorPlugin(): Plugin {
  const root = __dirname;
  const jsonDir               = resolve(root, 'src/data/json');
  const biomesPath            = resolve(jsonDir, 'biomes.json');
  const worldObjJsonPath      = resolve(root, 'src/data/json/world_objects.json');
  const civiliansPath         = resolve(root, 'src/data/json/civilians.json');
  const trainersPath          = resolve(root, 'src/data/json/trainers.json');
  const progressPath          = resolve(root, 'src/data/json/progress.json');
  const characterSpritesPath  = resolve(root, 'src/data/json/character_sprites.json');
  const creaturesPath         = resolve(root, 'src/data/json/creatures.json');
  const editorHtmlPath        = resolve(root, 'tools/map-editor.html');

  type CatalogoBiomas = Record<string, { mapa: string }>;

  function leerBiomas(): CatalogoBiomas {
    return JSON.parse(readFileSync(biomesPath, 'utf-8')) as CatalogoBiomas;
  }

  // El nombre de archivo sale siempre de biomes.json, nunca del pedido.
  function rutaMapa(biomaId: string): string {
    const biomas = leerBiomas();
    if (!Object.hasOwn(biomas, biomaId)) throw new Error(`Bioma desconocido: "${biomaId}"`);
    return resolve(jsonDir, biomas[biomaId].mapa);
  }

  function crearMapasFaltantes() {
    for (const biomaId of Object.keys(leerBiomas())) {
      const ruta = rutaMapa(biomaId);
      if (existsSync(ruta)) continue;
      writeFileSync(ruta, crearMapaVacio(), 'utf-8');
      console.log(`[map-editor] Creado un mapa vacío para "${biomaId}"`);
    }
  }

  function readBody(req: IncomingMessage): Promise<string> {
    return new Promise((res) => {
      let body = '';
      req.on('data', (c: Buffer) => { body += c.toString(); });
      req.on('end', () => res(body));
    });
  }

  function jsonOk(res: ServerResponse, data: unknown) {
    res.setHeader('Content-Type', 'application/json');
    res.statusCode = 200;
    res.end(JSON.stringify(data));
  }

  function jsonErr(res: ServerResponse, msg: string, code = 500) {
    res.setHeader('Content-Type', 'application/json');
    res.statusCode = code;
    res.end(JSON.stringify({ error: msg }));
  }

  return {
    name: 'map-editor',

    configureServer(server) {
      crearMapasFaltantes();

      server.middlewares.use((req: IncomingMessage, res: ServerResponse, next: () => void) => {
        const [url, query] = (req.url ?? '').split('?');
        const biomaId = new URLSearchParams(query).get('bioma') ?? 'pampa';

        // Serve editor HTML at /map-editor
        if (url === '/map-editor' || url === '/map-editor/') {
          try {
            const html = readFileSync(editorHtmlPath, 'utf-8');
            res.setHeader('Content-Type', 'text/html');
            res.end(html);
          } catch {
            jsonErr(res, 'map-editor.html not found', 404);
          }
          return;
        }

        // GET /api/map-editor/data  — load all JSON files
        if (req.method === 'GET' && url === '/api/map-editor/data') {
          try {
            let characterSprites: unknown = { sprites: [] };
            try {
              characterSprites = JSON.parse(readFileSync(characterSpritesPath, 'utf-8'));
            } catch {
              console.warn('[map-editor] character_sprites.json not found or malformed — using empty catalog');
            }
            let creatures: unknown[] = [];
            try {
              const rawCreatures = JSON.parse(readFileSync(creaturesPath, 'utf-8'));
              creatures = Array.isArray(rawCreatures) ? rawCreatures : ((rawCreatures as { criaturas?: unknown[] }).criaturas ?? []);
            } catch {
              console.warn('[map-editor] creatures.json not found or malformed — using empty list');
            }
            let progress: unknown = { flags: {}, counters: {}, variables: {} };
            try {
              progress = JSON.parse(readFileSync(progressPath, 'utf-8'));
            } catch {
              console.warn('[map-editor] progress.json not found or malformed — using empty catalog');
            }
            jsonOk(res, {
              biomes:           leerBiomas(),
              mapData:          JSON.parse(readFileSync(rutaMapa(biomaId), 'utf-8')),
              worldObjects:     JSON.parse(readFileSync(worldObjJsonPath, 'utf-8')),
              civilians:        JSON.parse(readFileSync(civiliansPath,    'utf-8')),
              trainers:         JSON.parse(readFileSync(trainersPath,     'utf-8')),
              progress,
              characterSprites,
              creatures,
            });
          } catch (e) {
            jsonErr(res, String(e));
          }
          return;
        }

        // POST /api/map-editor/save-map?bioma=<id>  — overwrite ese mapa
        if (req.method === 'POST' && url === '/api/map-editor/save-map') {
          readBody(req).then(body => {
            try {
              const ruta   = rutaMapa(biomaId);
              const nuevo  = JSON.parse(body) as { width: number; height: number };
              const actual = JSON.parse(readFileSync(ruta, 'utf-8')) as { width: number; height: number };
              if (nuevo.width !== actual.width || nuevo.height !== actual.height)
                throw new Error(`El tamaño no coincide con el mapa de "${biomaId}"`);
              writeFileSync(ruta, body, 'utf-8');
              jsonOk(res, { ok: true });
            } catch (e) {
              jsonErr(res, String(e), 400);
            }
          });
          return;
        }

        // POST /api/map-editor/save-objects  — overwrite world_objects.json
        if (req.method === 'POST' && url === '/api/map-editor/save-objects') {
          readBody(req).then(body => {
            try {
              JSON.parse(body);
              writeFileSync(worldObjJsonPath, body, 'utf-8');
              jsonOk(res, { ok: true });
            } catch (e) {
              jsonErr(res, String(e), 400);
            }
          });
          return;
        }

        // POST /api/map-editor/save-civilians  — full write of civilians.json
        // The editor is the source of truth for all civilian fields (position, nombre, spriteKey, dialogos).
        if (req.method === 'POST' && url === '/api/map-editor/save-civilians') {
          readBody(req).then(body => {
            try {
              const parsed = JSON.parse(body) as { civiles: Array<Record<string, unknown>> };
              if (!parsed || !Array.isArray(parsed.civiles)) throw new Error('Invalid payload: missing civiles array');
              writeFileSync(civiliansPath, JSON.stringify(parsed, null, 2) + '\n', 'utf-8');
              jsonOk(res, { ok: true });
            } catch (e) {
              jsonErr(res, String(e), 400);
            }
          });
          return;
        }

        // POST /api/map-editor/save-progress  — full write of progress.json
        if (req.method === 'POST' && url === '/api/map-editor/save-progress') {
          readBody(req).then(body => {
            try {
              const parsed = JSON.parse(body) as Record<string, unknown>;
              if (typeof parsed !== 'object' || parsed === null
                || typeof parsed['flags'] !== 'object'
                || typeof parsed['counters'] !== 'object'
                || typeof parsed['variables'] !== 'object') {
                throw new Error('Invalid payload: progress.json must have flags, counters and variables objects');
              }
              writeFileSync(progressPath, JSON.stringify(parsed, null, 2) + '\n', 'utf-8');
              jsonOk(res, { ok: true });
            } catch (e) {
              jsonErr(res, String(e), 400);
            }
          });
          return;
        }

        // POST /api/map-editor/save-trainers  — full write of trainers.json
        // The editor is the source of truth for all trainer fields.
        if (req.method === 'POST' && url === '/api/map-editor/save-trainers') {
          readBody(req).then(body => {
            try {
              const parsed = JSON.parse(body) as Array<Record<string, unknown>>;
              if (!Array.isArray(parsed)) throw new Error('Invalid payload: expected array');
              writeFileSync(trainersPath, JSON.stringify(parsed, null, 2) + '\n', 'utf-8');
              jsonOk(res, { ok: true });
            } catch (e) {
              jsonErr(res, String(e), 400);
            }
          });
          return;
        }

        next();
      });
    },
  };
}

// ── Vite config ───────────────────────────────────────────────────────────────
export default defineConfig({
  base: './',
  plugins: [mapEditorPlugin()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  server: {
    port: 5173,
    open: true,
  },
  build: {
    target: 'es2022',
    outDir: 'dist',
  },
});
