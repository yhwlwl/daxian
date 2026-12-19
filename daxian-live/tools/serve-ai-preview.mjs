/**
 * Tiny isolated Node adapter for the existing Pages chat handler.
 * Deployment: bundle this file with esbuild; use a loopback-only service and
 * a TLS reverse proxy with authentication. The API credential is a restricted service
 * credential file, not a browser/build environment variable.
 */
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { onRequestGet, onRequestPost } from '../functions/api/chat.ts';

const origin = 'https://www.tantantan.tech';
const port = 18731;
const apiKey = readFileSync(join(process.env.CREDENTIALS_DIRECTORY, 'llm-api-key'), 'utf8').trim();
if (!apiKey) throw new Error('Missing preview credential');
const env = {
  LLM_API_KEY: apiKey,
  DAXIAN_ENABLE_AI: process.env.DAXIAN_ENABLE_AI,
  LLM_API_BASE: process.env.LLM_API_BASE,
  LLM_MODEL: process.env.LLM_MODEL,
};
let day = '', used = 0, active = 0;
const maxDaily = 240;
const json = (res, status, body) => {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(body));
};
createServer(async (req,res) => {
  if (req.url !== '/api/chat') return json(res,404,{ok:false,reason:'not_found'});
  if (req.method !== 'GET' && req.method !== 'POST') return json(res,405,{ok:false,reason:'bad_method'});
  if (req.method === 'POST' && req.headers.origin !== origin) return json(res,403,{ok:false,reason:'bad_origin'});
  let slot = false;
  try {
    const headers = new Headers({'Content-Type':'application/json'});
    if (req.headers.origin) headers.set('Origin',req.headers.origin);
    headers.set('CF-Connecting-IP',String(req.headers['x-preview-client-ip'] || 'local').slice(0,64));
    let raw;
    if (req.method === 'POST') {
      const chunks = []; let bytes = 0;
      for await (const chunk of req) {
        bytes += chunk.length;
        if(bytes>24576) return json(res,413,{ok:false,reason:'request_too_large'});
        chunks.push(chunk);
      }
      raw = Buffer.concat(chunks).toString('utf8');
      const now = new Date().toISOString().slice(0,10);
      if (day !== now) {day=now;used=0;}
      if (active >= 3 || used >= maxDaily) return json(res,429,{ok:false,reason:'preview_budget'});
      active++; used++; slot=true;
    }
    const request = new Request(origin+'/api/chat',{method:req.method,headers,body:raw});
    const response = await (req.method==='GET'?onRequestGet:onRequestPost)({env,request});
    res.writeHead(response.status,Object.fromEntries(response.headers));
    res.end(await response.text());
  } catch {
    if (!res.headersSent) json(res,500,{ok:false,reason:'preview_error'});
    else res.end();
  } finally { if(slot) active--; }
}).listen(port,'127.0.0.1',()=>console.log('Daxian AI preview ready on loopback'));
