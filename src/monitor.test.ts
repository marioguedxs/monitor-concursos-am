import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { loadState, saveState } from "./state.js";
import {
  diffPortalLinks,
  escapeHtml,
  extractPortalSnapshot,
  isNoise,
  normalizeTitle,
} from "./utils.js";

test("escapeHtml escapa caracteres reservados do Telegram HTML", () => {
  const input = 'Edital <CGE-AM> & "TCE-AM" \'2027\'';
  const expected =
    "Edital &lt;CGE-AM&gt; &amp; &quot;TCE-AM&quot; &#39;2027&#39;";
  assert.equal(escapeHtml(input), expected);
});

test("normalizeTitle remove sufixo de veículo, acentos e pontuação", () => {
  const t1 = "Concurso TJ-AM 2027: Comissão formada! - Estratégia Concursos";
  const t2 = "Concurso TJ AM 2027 comissao formada - Gran Cursos";
  assert.equal(normalizeTitle(t1), "concurso tj am 2027 comissao formada");
  assert.equal(normalizeTitle(t1), normalizeTitle(t2));
});

test("isNoise filtra seleções irrelevantes e preserva concursos reais", () => {
  assert.equal(isNoise("TCE-AM abre edital de Residência Jurídica"), true);
  assert.equal(isNoise("TJ-AM divulga convocação de Estagiários"), true);
  assert.equal(isNoise("III Concurso de Artigos Científicos TCE-AM"), true);
  assert.equal(
    isNoise("CGE-AM forma comissão para Auditor de Controle Interno"),
    false,
  );
  assert.equal(
    isNoise("TJ-AM prevê 400 vagas para Analista e Assistente Judiciário"),
    false,
  );
});

test("extractPortalSnapshot resolve links relativos, filtra ruído e detecta novos PDFs", () => {
  const html = `
    <html>
      <body>
        <nav><a href="/menu">Menu</a></nav>
        <main>
          <a href="#topo">Topo</a>
          <a href="javascript:void(0)">JS</a>
          <a href="/editais/estagio-2027.pdf">Seleção de Estágio</a>
          <a href="/editais/comissao-cge-2027.pdf">Portaria da Comissão 2027</a>
        </main>
        <footer><a href="/contato">Contato</a></footer>
      </body>
    </html>
  `;

  const snapshot = extractPortalSnapshot(
    html,
    "https://www.cge.am.gov.br/concursos/",
    "main, .entry-content",
  );

  assert.equal(snapshot.links.length, 1);
  assert.deepEqual(snapshot.links[0], {
    url: "https://www.cge.am.gov.br/editais/comissao-cge-2027.pdf",
    text: "Portaria da Comissão 2027",
  });

  const novos = diffPortalLinks(
    ["https://www.cge.am.gov.br/editais/outro.pdf"],
    snapshot.links,
  );
  assert.equal(novos.length, 1);
  assert.equal(novos[0]?.text, "Portaria da Comissão 2027");

  const semNovos = diffPortalLinks(
    ["https://www.cge.am.gov.br/editais/comissao-cge-2027.pdf"],
    snapshot.links,
  );
  assert.equal(semNovos.length, 0);
});

test("loadState e saveState aplicam defaults, deduplicam e limitam histórico a 400 itens", () => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "monitor-state-"));
  const stateFile = path.join(tempDir, "state.json");

  try {
    const initial = loadState(stateFile);
    assert.equal(initial.version, 1);
    assert.equal(initial.seenLinks.length, 0);

    for (let i = 0; i < 450; i++) {
      initial.seenLinks.push(`https://exemplo.com/${i}`);
      initial.seenTitles.push(`titulo ${i}`);
    }
    initial.seenLinks.push("https://exemplo.com/449");

    saveState(initial, stateFile);
    const reloaded = loadState(stateFile);

    assert.equal(reloaded.seenLinks.length, 400);
    assert.equal(reloaded.seenTitles.length, 400);
    assert.equal(reloaded.seenLinks[0], "https://exemplo.com/50");
    assert.equal(reloaded.seenLinks[399], "https://exemplo.com/449");
    assert.ok(reloaded.lastRunAt !== null);
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
});
