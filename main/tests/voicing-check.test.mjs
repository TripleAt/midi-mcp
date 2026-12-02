import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { promises as fs } from "node:fs";
import path from "node:path";
import test from "node:test";
import { auditVoicing, parseChord } from "../tools/check/voicing.mjs";

const root = process.cwd();
const cli = path.join(root, "main", "tools", "check-voicing.mjs");

test("parses roots, qualities and slash basses", () => {
  const bm7 = parseChord("Bm7");
  assert.equal(bm7.rootPc, 11);
  assert.deepEqual(bm7.quality.required, [0, 3, 10]);
  assert.equal(bm7.bassPc, null);

  const slash = parseChord("A/C#");
  assert.equal(slash.rootPc, 9);
  assert.equal(slash.bassPc, 1);

  assert.equal(parseChord("H7"), null);
  assert.equal(parseChord("Bm13"), null);
  assert.equal(parseChord("C/"), null);
  assert.equal(parseChord("Cconstructor"), null);

  const altered = parseChord("E7#9");
  assert.equal(altered.rootPc, 4);
  assert.deepEqual(altered.quality.required, [0, 4, 10, 3]);
});

test("a 7th chord with only a triad is a finding", () => {
  const findings = auditVoicing("Bm7", [47, 54, 59, 62]);
  assert.equal(findings.length, 1);
  assert.equal(findings[0].kind, "missing");
  assert.equal(findings[0].degree, "7th");
  assert.equal(findings[0].pc, 9);
});

test("a voiced 7th chord passes", () => {
  assert.deepEqual(auditVoicing("Bm7", [47, 54, 57, 62]), []);
  assert.deepEqual(auditVoicing("F#m7", [42, 49, 57, 64]), []);
  assert.deepEqual(auditVoicing("Em7", [40, 47, 55, 62]), []);
});

test("add9 needs the 9th and slash chords need their bass", () => {
  assert.deepEqual(auditVoicing("Dadd9", [50, 57, 64, 66]), []);
  assert.deepEqual(auditVoicing("A/C#", [49, 52, 57, 61]), []);

  const missingNinth = auditVoicing("Dadd9", [50, 57, 62, 66]);
  assert.equal(missingNinth.length, 1);
  assert.equal(missingNinth[0].degree, "9th");

  const wrongBass = auditVoicing("A/C#", [45, 52, 57, 61]);
  assert.equal(wrongBass[0].kind, "bass");
});

test("altered dominants used by the funk skill parse and pass", () => {
  assert.deepEqual(auditVoicing("E7#9", [40, 56, 59, 62, 67]), []);
  assert.equal(auditVoicing("E7#9", [40, 56, 59, 62])[0].degree, "#9");
});

test("a mislabelled chord is caught", () => {
  // "Fm7" written over an F#m voicing: root, 3rd and 7th are all wrong.
  const findings = auditVoicing("Fm7", [42, 49, 54, 57]);
  assert.ok(findings.length >= 3);
  assert.ok(findings.some((finding) => finding.degree === "root"));
});

test("the CLI reports findings and honours --strict", async (t) => {
  const dir = path.resolve(root, "tmp", `voicing-${process.pid}-${Date.now()}`);
  await fs.mkdir(dir, { recursive: true });
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const chartPath = path.join(dir, "chart.json");
  await fs.writeFile(
    chartPath,
    JSON.stringify({
      chords: [
        { symbol: "Bm7", notes: [47, 54, 59, 62] },
        { symbol: "G", notes: [43, 50, 55, 59] },
        { symbol: "A/C#", notes: [49, 52, 57, 61] },
      ],
    })
  );

  const plain = spawnSync(process.execPath, [cli, chartPath], { cwd: root, encoding: "utf8" });
  assert.equal(plain.status, 0, plain.stderr);
  assert.match(plain.stdout, /Bm7: 7th \(A\) is not in the voicing/);

  const strict = spawnSync(process.execPath, [cli, chartPath, "--strict"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(strict.status, 1);

  const json = spawnSync(process.execPath, [cli, chartPath, "--json"], {
    cwd: root,
    encoding: "utf8",
  });
  assert.equal(JSON.parse(json.stdout).count, 1);
});
