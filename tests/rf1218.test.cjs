require('./register.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const ai = require('../lib/free-ai.ts');
const {extractComplianceMatrix} = require('../lib/gemini.ts');

test('refuse missing, denied, throttled and unverified daily counters before POST', async t => {
  const old = process.env.OPENROUTER_API_KEY;
  process.env.OPENROUTER_API_KEY = 'local-placeholder';
  t.after(() => { if(old) process.env.OPENROUTER_API_KEY=old; else delete process.env.OPENROUTER_API_KEY; });
  let keyResponse, posts = 0;
  t.mock.method(global,'fetch', async url => {
    if(url.endsWith('/models')) return Response.json({data:[{id:ai.DEFAULT_FREE_MODEL,pricing:{prompt:'0',completion:'0'}}]});
    if(url.endsWith('/key')) return keyResponse();
    posts++;
    throw Error('unknown POST outcome');
  });
  for(const [status,code] of [[401,'MODEL_ACCESS_DENIED'],[403,'MODEL_ACCESS_DENIED'],[429,'QUOTA_CHECK_BUSY'],[500,'KEY_CHECK_FAILED']]){
    keyResponse=()=>new Response('private response',{status});
    await assert.rejects(ai.complete('MATRIX','test',true),e=>e.code===code&&!JSON.stringify(ai.errorResponse(e,'en')).includes('private'));
  }
  for(const invalid of [undefined,{limit:0,remaining:0},{limit:50,remaining:51},{limit:50,remaining:'50'},{remaining:49}]){
    keyResponse=()=>Response.json({data:{free_model_daily_requests:invalid}});
    await assert.rejects(ai.complete('MATRIX','test',true),{code:'KEY_CHECK_FAILED'});
  }
  keyResponse=()=>new Response('bad JSON');
  await assert.rejects(ai.complete('MATRIX','test',true),{code:'KEY_CHECK_FAILED'});
  keyResponse=()=>{throw Error('offline')};
  await assert.rejects(ai.complete('MATRIX','test',true),{code:'KEY_CHECK_FAILED'});
  assert.equal(posts,0);
  keyResponse=()=>Response.json({data:{free_model_daily_requests:{limit:50,remaining:11}}});
  await assert.rejects(ai.complete('DRAFT','test',true),{code:'MODEL_TIMEOUT'});
  assert.equal(posts,1);
});

test('reject missing numbered obligations and negated required, flag separate review',async t=>{
  const lines=['Offers must include a signed declaration.', 'Delivery shall take 35 days.', 'A brochure is not required.', 'Training is to be clarified.'];
  const text=lines.map((line,i)=>(i+1)+'. '+line).join('\n');
  let items=[];
  t.mock.method(ai,'jsonResult',async()=>({items}));
  for(const n of [1,3,2]){
    items=lines.slice(0,n).map((requirementText,i)=>({requirementText,sourceSection:(i+1)+'.'}));
    if(n!==2) await assert.rejects(extractComplianceMatrix(text,'default','en'),{diagnostic:'MATRIX_OBLIGATION'});
    else assert.deepEqual((await extractComplianceMatrix(text,'default','en')).reviewNotes,['Optional · 3. '+lines[2],'Clarify · 4. '+lines[3]]);
  }
});

test('use the printed number when an exact unique source line has an incomplete model label',async t=>{
  const quote='The bidder must provide a signed declaration of eligibility before the deadline.';
  t.mock.method(ai,'jsonResult',async()=>({items:[{requirementText:quote,sourceSection:'8'}]}));
  for(const [text,label] of [
    ['[PAGE 1]\n8. '+quote,'8.'],
    ['[SECTION: Word document; page numbers unavailable]\n12.3) '+quote,'12.3)'],
    ['8. '+quote+'\n9. '+quote,''],
    ['[PAGE 1]\n'+quote,''],
  ]) {
    const result=await extractComplianceMatrix(text,'default','en');
    assert.equal(result.items[0].sourceSection,label);
  }
});
