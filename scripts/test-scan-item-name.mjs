import test from 'node:test';
import assert from 'node:assert/strict';
import { conciseWasteItemName } from '../src/services/itemName.js';
import { normalizeScanResult } from '../server/scan.mjs';
const base={status:'identified',itemName:'Giấy vo tròn',materialId:'paper',confidence:'high',reason:'Giấy bị vo lại.',instructions:[],warnings:[]};
test('Names omit colors and shape without changing material classification',()=>{
  const examples=[['Giấy vo tròn','Giấy'],['Tờ giấy bị vo tròn','Giấy'],['Giấy màu trắng','Giấy'],['Chai nhựa màu xanh','Chai nhựa'],['Chai nhựa bị móp','Chai nhựa'],['Chai nước bằng nhựa trong suốt','Chai nhựa'],['Vỏ chuối','Vỏ chuối']];
  for(const [input,output] of examples)assert.equal(conciseWasteItemName(input),output);
  const result=normalizeScanResult(base);assert.equal(result.itemName,'Giấy');assert.equal(result.materialId,'paper');assert.equal(result.reason,base.reason);
});
