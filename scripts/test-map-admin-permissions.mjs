import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const map=readFileSync(new URL('../src/screens/MapScreen.jsx',import.meta.url),'utf8');
const admin=readFileSync(new URL('../src/screens/Admin.jsx',import.meta.url),'utf8');

test('User-facing map is read-only for collection-point management',()=>{
  assert.doesNotMatch(map,/label="Thêm điểm thu gom"|onLongPress=\{addAtPoint\}|onAdd=\{newPlace\}|<AddPlaceForm\b|Thêm địa điểm của tôi/);
  assert.doesNotMatch(map,/onEdit=\{|onDelete=\{\/\/>/);
});
test('Admin has an interactive coordinate picker and sends location to the server',()=>{
  assert.match(admin,/import \{ MapPointPicker \}/);
  assert.match(admin,/<MapPointPicker\b/);
  assert.match(admin,/onConfirm=\{confirmPickedPoint\}/);
  assert.match(admin,/const confirmPickedPoint=coords=>/);
  assert.match(admin,/latitude:String\(coords.latitude\),longitude:String\(coords.longitude\)/);
  assert.match(admin,/act\('points',\{action:editingPoint==='new'\?'create':'update'/);
  assert.match(admin,/role==='admin'/);
});
