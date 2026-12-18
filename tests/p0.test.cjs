require('./register.cjs');
const test = require('node:test');
const assert = require('node:assert/strict');
const { interactionEvent } = require('../lib/tool-events.ts');
const { createToolJourney } = require('../lib/tool-journey.ts');
const { errorResponse, ToolError } = require('../lib/free-ai.ts');

test('demo and feedback use fixed names, carry QA and never count as tool outcomes', () => {
  const calls = [];
  global.window = { location: {hostname:'preview.invalid',search:'?qa=1'},gtag:(...a)=>calls.push(a) };
  try {
    interactionEvent('feedback_open','zh');
    window.location.hostname='rfpai.io';
    interactionEvent('private text','zh');
    interactionEvent('feedback_open','private text');
    interactionEvent('feedback_open','zh','private text');
    interactionEvent('matrix_demo_complete','en');
    assert.deepEqual(calls.filter(c=>c[0]==='event'),[
      ['event','feedback_open',{ui_language:'zh',test_mode:'qa'}],
      ['event','matrix_demo_complete',{ui_language:'en',test_mode:'qa'}],
    ]);
  } finally { delete global.window; }
});

test('file format and size follow the attempt without document data', async () => {
  const before=global.fetch,calls=[];
  global.window={location:{hostname:'rfpai.io',search:'?qa=1'},gtag:(...a)=>calls.push(a)};
  try {
    const j=createToolJourney('matrix','en');
    for(const [diagnostic,expected] of [['LIMIT_PAGES','LIMIT_PAGES'],['private','DOCUMENT_TOO_LONG']]){
      j.selectFile({name:'private.pdf',size:800}); j.begin();
      global.fetch=async()=>Response.json({code:'DOCUMENT_TOO_LONG',diagnostic},{status:413});
      await j.request('/api/analyze',{});j.failure();
      const row=calls.filter(c=>c[1]==='tool_failure').at(-1)[2];
      assert.equal(row.reason_code,expected);assert.equal(row.test_mode,'qa');
      assert.equal(row.input_format,'pdf');assert.equal(row.size_bucket,'under_512kb');
    }
    assert(!JSON.stringify(calls).includes('private'));
  } finally { delete global.window; global.fetch=before; }
});

test('diagnostics preserve public error codes and discard unrecognized details',()=>{
  const error=new ToolError('INVALID_AI_RESULT',502,'失败','Failed','MATRIX_SOURCE');
  assert.deepEqual(errorResponse(error,'en').body,{error:'Failed',code:'INVALID_AI_RESULT',diagnostic:'MATRIX_SOURCE'});
  error.diagnostic='secret clause';
  assert.equal(errorResponse(error,'zh').body.diagnostic,'UNKNOWN');
});

test('distinguish page count, character count and both while keeping 413',async()=>{
  const pdfPath=require.resolve('pdf-parse');
  const old=require.cache[pdfPath];
  let numpages=50, text='a'.repeat(60000);
  require.cache[pdfPath]={exports:async(input, options)=>{
    assert.equal(Buffer.isBuffer(input),false);
    for (let n=1;n<=numpages;n++) await options.pagerender({pageNumber:n,getTextContent:async()=>({items:[]})});
    return {numpages,text};
  },loaded:true};
  try {
    const {readDocument}=require('../lib/document-input.ts');
    const f=new File(['fixture'],'QA.pdf');
    assert.equal((await readDocument(f)).pages,50);
    for (const [n,len,why] of [[51,60000,'LIMIT_PAGES'],[50,60001,'LIMIT_CHARS'],[51,60001,'LIMIT_BOTH']]) {
      numpages=n;text='a'.repeat(len);
      await assert.rejects(readDocument(f),e=>e.status===413 && e.code==='DOCUMENT_TOO_LONG' && e.diagnostic===why);
    }
  } finally { if(old)require.cache[pdfPath]=old;else delete require.cache[pdfPath]; }
});

test('distinguish invalid matrix results without returning unverified clauses',async()=>{
  const ai=require('../lib/free-ai.ts'), original=ai.jsonResult;
  const {extractComplianceMatrix}=require('../lib/gemini.ts');
  const text='The supplier must respond within two hours. Optional example. '+ 'Public fictional clause. '.repeat(5);
  try {
    for(const [result,why] of [[{},'MATRIX_FORMAT'],[{items:[]},'MATRIX_EMPTY'],
      [{items:[{requirementText:'Supplier must pay.'}]},'MATRIX_SOURCE'],
      [{items:[{requirementText:'Optional example.'}]},'MATRIX_OBLIGATION']]){
      ai.jsonResult=async()=>result;
      await assert.rejects(extractComplianceMatrix(text),e=>e.code==='INVALID_AI_RESULT' && e.diagnostic===why);
    }
  } finally { ai.jsonResult=original; }
});
