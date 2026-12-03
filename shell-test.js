const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const test = require('node:test');

test('workspace opened in its own frame navigates the top-level window', () => {
  let destination;
  const location = {origin:'http://127.0.0.1:3103',href:'http://127.0.0.1:3103/?customer=1'};
  const top = {location:{origin:location.origin,replace:url=>{destination=url;}}};
  const window = {location,top};
  vm.runInNewContext(fs.readFileSync('app.js','utf8'), {window});
  assert.equal(destination, location.href);
});
