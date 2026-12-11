const fs=require('fs'),path=require('path'),parser=require('@babel/parser');
function walk(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(dir,e.name)):[path.join(dir,e.name)]);}
const files=['App.jsx','index.js',...walk('src')].filter(f=>/\.(jsx?|tsx?)$/.test(f));let errors=0;
for(const file of files){try{parser.parse(fs.readFileSync(file,'utf8'),{sourceType:'module',plugins:file.endsWith('.ts')||file.endsWith('.tsx')?['jsx','typescript']:['jsx']});}catch(e){errors++;console.error(file+': '+e.message);}}
if(errors)process.exit(1);console.log(`SOURCE_CHECK_SUCCESS: ${files.length} source files parsed`);
