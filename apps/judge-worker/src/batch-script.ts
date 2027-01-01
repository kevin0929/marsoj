export function batchInputName(index: number) {
  return `mars_${index}.in`;
}

/**
 * Runs the program once per input inside one sandbox and stops at the first
 * failure. Stdout holds one `T user system` line per completed case, then `E`,
 * one size line per case and all outputs.
 * The timing lines come out as cases finish, so they survive a time limit.
 */
export function createBatchScript(runCommand: string, count: number) {
  return `TIMEFORMAT='%3U %3S'
program() {
${runCommand}
}
outputs=()
for ((i = 0; i < ${count}; i++)); do
  { time program < mars_$i.in > mars_$i.out 2> /dev/null; } 2> mars_time || break
  while read -r line; do times=$line; done < mars_time
  echo "T $times"
  outputs+=(mars_$i.out)
done
echo E
if ((\${#outputs[@]})); then
  stat -c %s "\${outputs[@]}"
  cat "\${outputs[@]}"
fi
exit 0
`;
}

export interface BatchOutput {
  timesMs: number[];
  /** Missing when the script was stopped before it could finish. */
  outputs?: Buffer[];
}

export function parseBatchOutput(stdout: Buffer): BatchOutput | null {
  let offset = 0;
  const readLine = () => {
    const end = stdout.indexOf(0x0a, offset);
    if (end === -1) return null;
    const line = stdout.toString('latin1', offset, end);
    offset = end + 1;
    return line;
  };
  const readBytes = (sizeLine: string | null) => {
    if (sizeLine === null || !/^\d+$/.test(sizeLine)) return null;
    const end = offset + Number(sizeLine);
    if (end > stdout.length) return null;
    const bytes = stdout.subarray(offset, end);
    offset = end;
    return bytes;
  };

  const timesMs: number[] = [];
  let line = readLine();
  for (; line?.startsWith('T '); line = readLine()) {
    const [user, system] = line.slice(2).split(' ').map(Number);
    const milliseconds = Math.round(((user ?? NaN) + (system ?? NaN)) * 1000);
    if (!Number.isFinite(milliseconds)) return null;
    timesMs.push(milliseconds);
  }
  if (line !== 'E') return { timesMs };

  const sizes = timesMs.map(() => readLine());
  const outputs: Buffer[] = [];
  for (const size of sizes) {
    const output = readBytes(size);
    if (!output) return null;
    outputs.push(output);
  }
  return { timesMs, outputs };
}
