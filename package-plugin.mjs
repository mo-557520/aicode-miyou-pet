import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildPlugin } from './build.mjs';
export async function packagePlugin({root, output, build, sdk}) {
  const stage=await fs.mkdtemp(path.join(os.tmpdir(),'miyou-package-'));
  try {
    await buildPlugin({root,output:stage,build,sdk});
    const manifest=JSON.parse(await fs.readFile(path.join(root,'plugin.json'),'utf8'));
    const files=new Map();
    async function collect(relative, base='') {
      const clean=relative.split(/[?#]/)[0];
      if(!clean || clean.startsWith('#') || clean.startsWith('/') || /^[a-z]+:/i.test(clean)) return;
      const normalized=path.posix.normalize(path.posix.join(base,clean));
      if(normalized.startsWith('../') || normalized.includes('\\') || path.isAbsolute(normalized)) throw Error('Unsafe reference: '+relative);
      if(files.has(normalized)) return;
      if(/(^|\/)(?:node_modules|src|tests|modules)(\/|$)/.test(normalized) || /pages\/config\.(?:js|html)$/.test(normalized)) throw Error('Source or obsolete reference: '+normalized);
      const built=/^(?:dist\/|pages\/(?:pet|chat|bubble|config2)\.js$)/.test(normalized);
      const full=path.join(built?stage:root,normalized);
      const data=await fs.readFile(full);
      const limit=normalized==='plugin.json'?262144:normalized===manifest.runtime.entry||normalized.endsWith('.html')?524288:4194304;
      if(data.length>limit) throw Error('File too large: '+normalized);
      files.set(normalized,data);
      if(/\.(?:html|css|js)$/.test(normalized)) {
        const text=data.toString('utf8');
        const patterns=normalized.endsWith('.html')?[/\b(?:src|href)=["']([^"']+)["']/g]:normalized.endsWith('.css')?[/url\(\s*["']?([^\s)'"#]+)["']?\s*\)/g]:[/["'](\.\.?\/[^"']+\.(?:svg|webp|png|jpe?g|gif)(?:\?[^"']*)?)["']/g];
        for(const pattern of patterns) for(const match of text.matchAll(pattern)) await collect(match[1],path.posix.dirname(normalized));
      }
    }
    await collect('plugin.json');
    async function references(value,key='') {
      if(Array.isArray(value)) {for(const child of value)await references(child);}
      else if(value && typeof value==='object'){for(const [name,child]of Object.entries(value))await references(child,name);}
      else if(typeof value==='string' && ['entry','page','inputSchema','icon'].includes(key) && value.includes('/'))await collect(value);
    }
    await references(manifest);
    if(files.size>512)throw Error('Too many package files');
    const size=[...files.values()].reduce((total,data)=>total+data.length,0);
    if(size>33554432)throw Error('Uncompressed package exceeds limit');
    const payload=path.join(stage,'payload');
    for(const [file,data]of files){await fs.mkdir(path.dirname(path.join(payload,file)),{recursive:true});await fs.writeFile(path.join(payload,file),data);}
    await fs.mkdir(output,{recursive:true});
    const filename=path.join(output,manifest.id+'_'+manifest.version+'.zip');
    const script="import pathlib,sys,zipfile,os; root=pathlib.Path(sys.argv[1]); target=pathlib.Path(sys.argv[2]); z=zipfile.ZipFile(target,'x',zipfile.ZIP_DEFLATED); [z.write(p,p.relative_to(root).as_posix()) for p in sorted(root.rglob('*')) if p.is_file()]; z.close(); z=zipfile.ZipFile(target); assert z.testzip() is None; z.close(); assert target.stat().st_size<=16777216";
    const temporaryArchive=path.join(stage,'checked.zip');
    const result=spawnSync('python3',['-c',script,payload,temporaryArchive],{encoding:'utf8'});
    if(result.status!==0)throw Error(result.stderr||'Archive creation failed');
    await fs.copyFile(temporaryArchive,filename,1);
    return {path:filename,files:[...files.keys()].sort(),uncompressedBytes:size};
  } finally {await fs.rm(stage,{recursive:true,force:true});}
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  const root=path.dirname(fileURLToPath(import.meta.url));
  const {build}=process.env.MIYOU_ESBUILD?await import(pathToFileURL(path.resolve(process.env.MIYOU_ESBUILD))):await import('esbuild');
  console.log(JSON.stringify(await packagePlugin({root,output:path.resolve(process.argv[2]||'/root/releases/miyou-pet'),build,sdk:process.env.MIYOU_SDK}),null,2));
}
