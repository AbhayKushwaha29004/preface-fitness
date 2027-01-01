const {readdirSync}=require('node:fs');
const {spawnSync}=require('node:child_process');
process.chdir(__dirname);
for (const test of readdirSync('tests').filter(f=>f.endsWith('.cjs')).sort()){
  console.log('Testing',test);
  const result=spawnSync(process.execPath,['tests/'+test],{stdio:'inherit'});
  if(result.status!==0) process.exitCode=1;
}
