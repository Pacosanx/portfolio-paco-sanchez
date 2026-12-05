import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
const root=path.resolve('dist');
const types={'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.svg':'image/svg+xml','.jpg':'image/jpeg','.png':'image/png','.gif':'image/gif','.webp':'image/webp','.mp4':'video/mp4','.webm':'video/webm','.woff2':'font/woff2'};
http.createServer((req,res)=>{
  let requested;
  try{requested=decodeURIComponent(new URL(req.url,'http://localhost').pathname)}catch{res.writeHead(400);res.end();return}
  let file=path.resolve(root,'.'+requested);
  if(!file.startsWith(root+path.sep)&&file!==root){res.writeHead(403);res.end();return}
  try{if(fs.statSync(file).isDirectory())file=path.join(file,'index.html');const type=types[path.extname(file)]||'application/octet-stream',size=fs.statSync(file).size,range=/^bytes=(d*)-(d*)$/.exec(req.headers.range||'');if(range){const start=range[1]===''?Math.max(0,size-Number(range[2])):Number(range[1]),end=range[1]===''||range[2]===''?size-1:Math.min(size-1,Number(range[2]));if(start>end||start>=size){res.writeHead(416,{'Content-Range':`bytes */${size}`});res.end();return}res.writeHead(206,{'Content-Type':type,'Content-Range':`bytes ${start}-${end}/${size}`,'Content-Length':end-start+1,'Accept-Ranges':'bytes','Cache-Control':'no-store'});fs.createReadStream(file,{start,end}).pipe(res);return}const body=fs.readFileSync(file);res.writeHead(200,{'Content-Type':type,'Content-Length':size,'Accept-Ranges':'bytes','Cache-Control':'no-store'});res.end(body)}catch{res.writeHead(404);res.end('No encontrado')}
}).listen(4173,'127.0.0.1',()=>console.log('Local: http://127.0.0.1:4173'));
