import test from 'node:test';
import assert from 'node:assert/strict';
process.env.VERCEL='1';
process.env.DATABASE_URL='postgres://test:test@localhost/test';
process.env.SESSION_SECRET='local-test-secret-not-used-in-production';
process.env.ADMIN_ACCESS_CODE='local-test-admin';
const {db,pool}=await import('./sdk.js');
const {default:app}=await import('./index.js');
const category='d69cd142-7d11-42ae-9779-3e9ab4c54c76';

test('multipart evidence submission validates input and persists all records atomically',async()=>{
 const originalQuery=db.query, originalConnect=pool.connect;
 let failCheck=false,transactions=[];
 db.query=async sql=>{
  if(sql.includes('JOIN eco_member_accounts'))return {rows:[{id:'test-member',email:'test@example.org',name:'Test'}]};
  if(sql.includes('allowed_email_domains'))return {rows:[]};
  if(sql.includes('FROM eco_profiles'))return {rows:[{user_id:'test-member'}]};
  if(sql.includes('FROM waste_categories'))return {rows:[{id:category}]};
  if(sql.includes('COUNT(*)'))return {rows:[{n:0}]};
  throw new Error('Unexpected read: '+sql);
 };
 pool.connect=async()=>{
  const calls=[];transactions.push(calls);
  return {release(){},async query(sql,params){
   calls.push({sql,params});
   if(failCheck&&sql.includes('INSERT INTO automated_checks'))throw new Error('simulated write failure');
   return {rowCount:1,rows:sql.includes('INSERT INTO waste_reports')?[{id:params[0],status:'pending_admin'}]:[]};
  }};
 };
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const url=`http://127.0.0.1:${server.address().port}/api/student/reports`;
 async function submit(overrides={},type='image/png'){
  const fd=new FormData();
  for(const [key,val]of Object.entries({category_id:category,description:'Memilah sampah plastik',latitude:'-6.92',longitude:'107.6',gps_accuracy:'8',...overrides}))fd.set(key,val);
  fd.set('photo',new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aK1kAAAAASUVORK5CYII=','base64')],{type}),'evidence.png');
  return fetch(url,{method:'POST',headers:{cookie:'eco_member_session='+'a'.repeat(64)},body:fd});
 }
 try{
  let response=await submit();assert.equal(response.status,201);
  assert.equal((await response.json()).automated_checks.length,6);
  assert.equal(transactions[0][0].sql,'BEGIN');
  assert.equal(transactions[0].at(-1).sql,'COMMIT');
  assert.equal(transactions[0].filter(x=>x.sql.includes('INSERT INTO')).length,9);
  for(const input of [{latitude:''},{longitude:''},{gps_accuracy:'-1'},{category_id:'bad-id'}])assert.equal((await submit(input)).status,400);
  assert.equal((await submit({},'text/plain')).status,415);
  assert.equal(transactions.length,1,'invalid evidence must not start writes');
  failCheck=true;response=await submit();assert.equal(response.status,500);
  assert.equal(transactions[1].at(-1).sql,'ROLLBACK');
  assert.ok(!transactions[1].some(x=>x.sql==='COMMIT'));
 }finally{
  await new Promise(r=>server.close(r));db.query=originalQuery;pool.connect=originalConnect;
 }
});
