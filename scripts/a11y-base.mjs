// Une los resultados de `ACTUALIZAR_A11Y=1 npx playwright test accesibilidad` en a11y-conocidos.json.
// Conserva los "motivo" ya escritos; las reglas nuevas quedan con motivo "POR REVISAR".
import fs from 'node:fs';
import path from 'node:path';

const dir = path.join('test-results', 'a11y');
if (!fs.existsSync(dir)) { console.error('Primero corre: ACTUALIZAR_A11Y=1 npx playwright test accesibilidad'); process.exit(2); }
const archivo = 'a11y-conocidos.json';
const previo = fs.existsSync(archivo) ? JSON.parse(fs.readFileSync(archivo, 'utf8')) : {};
const base = {};
for (const f of fs.readdirSync(dir)) {
  const { ruta, reglas } = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  for (const id of reglas) {
    base[id] ??= { motivo: previo[id]?.motivo ?? 'POR REVISAR', rutas: [] };
    if (!base[id].rutas.includes(ruta)) base[id].rutas.push(ruta);
  }
}
for (const b of Object.values(base)) b.rutas.sort();
fs.writeFileSync(archivo, JSON.stringify(Object.fromEntries(Object.entries(base).sort()), null, 2) + '\n');
console.log(`a11y-conocidos.json: ${Object.keys(base).length} reglas`);
