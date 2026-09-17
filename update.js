const fs = require('fs');
const file = 'src/lib/data/vulnerabilities.ts';
let data = fs.readFileSync(file, 'utf8');

const regex = /(tags:\s*\[[^\]]*\])(\s*?)(?=\})/g;
const replacement = $1,\n    prevention: "Implement defense-in-depth strategies, follow OWASP secure coding guidelines, and validate all user inputs.",\n    solution: "Analyze the application behavior, find the vulnerability class, and construct a targeted payload.";

let modifiedData = data.replace(regex, replacement);
fs.writeFileSync(file, modifiedData);
console.log('Success');
