import fs from 'node:fs';
import path from 'node:path';

const copyDir = (src: string, dest: string, ext: string) => {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const file of fs.readdirSync(src)) {
    if (file.endsWith(ext)) {
      fs.copyFileSync(path.join(src, file), path.join(dest, file));
    }
  }
};

copyDir('server/src/db/migrations', 'server/dist/db/migrations', '.sql');
copyDir('server/src/data', 'server/dist/data', '.json');
