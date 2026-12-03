import test from 'node:test';
import assert from 'node:assert/strict';
import {scenarioStep} from '../src/scenario.mjs';
import {answerQuestion,classifyQuestion} from '../src/assistant.mjs';
test('assistant grounds healthy and critical payroll answers',async()=>{
 assert.match(answerQuestion('Can I cover payroll?',await scenarioStep(0)),/\$11,000\.00.*110\.0%/);
 assert.match(answerQuestion('Can I pay employees?',await scenarioStep(2)),/\$870\.00 short/);
});
test('assistant distinguishes current coverage from a hypothetical shock',async()=>{
 assert.match(answerQuestion('What if prices drop?',await scenarioStep(1)),/93\.5%.*not a prediction/);
});
test('SOL-only stress does not reduce ineligible payroll reserves',async()=>{
 const answer=answerQuestion('What if SOL drops by 20%?',await scenarioStep(0));
 assert.match(answer,/\$23,000\.00.*\$11,000\.00.*110\.0%/);
});
test('assistant refuses execution and unknown custom asset',async()=>{
 assert.equal(classifyQuestion('buy SOL'),'help');
 assert.match(answerQuestion('What if ETH drops by 20%?',await scenarioStep(0)),/Which asset/);
});
test('assistant does not invent coverage when prices are missing',()=>{
 assert.match(answerQuestion('Can I cover payroll?',{report:{coverage:null}}),/cannot be confirmed/);
});

test('assistant rejects execution even if AI chooses a different intent',async()=>{
 assert.match(answerQuestion('Buy SOL if it drops by 20%',await scenarioStep(0),{intent:'stress'}),/cannot execute/);
});
test('assistant handles zero coverage and known payroll without dividing by zero',()=>{
 assert.match(answerQuestion('Can I cover payroll?',{payrollUsd:10000,report:{reserve:0,coverage:0}}),/\$10,000\.00 short/);
});
test('assistant asks for single unambiguous percentage',async()=>{
 assert.match(answerQuestion('What if SOL drops by 20% or 40%?',await scenarioStep(0)),/one price-drop/);
 assert.match(answerQuestion('What if SOL drops by -20%?',await scenarioStep(0)),/between 0% and 100%/);
});
test('assistant answers reserve and expense calculations',async()=>{
 const s=await scenarioStep(0);
 assert.match(answerQuestion('How much can I spend?',s),/\$1,000\.00/);
 assert.match(answerQuestion('Can I spend $1,500?',s),/block \$1,500\.00/);
 assert.match(answerQuestion('Can I spend $500?',s),/allow review/);
 assert.match(answerQuestion('Can I spend -500?',s),/Enter one/);
});
test('assistant explains sources, allocation and definitions',async()=>{
 const s=await scenarioStep(0);
 assert.match(answerQuestion('Where does the data come from?',s),/made-up example/);
 assert.match(answerQuestion('What is stablecoin?',s),/market price can still change/);
 assert.match(answerQuestion('How much SOL do I have?',s),/SOL: \$15,000\.00/);
});
test('follow-ups use prior hypothetical and expense context',async()=>{
 const {contextualQuestion}=await import('../src/assistant.mjs');
 assert.equal(contextualQuestion('What about 30%?','What if SOL drops by 20%?'),'What if SOL drops by 30%?');
 assert.equal(contextualQuestion('What about USDC?','What if SOL drops by 20%?'),'What if USDC drops by 20%?');
 assert.equal(contextualQuestion('What about $500?','Can I spend $1500?'),'Can I spend $500 from payroll funds?');
});

test("simple prompts route to useful answers",async()=>{const s=await scenarioStep(0);assert.equal(classifyQuestion("Can I pay my team?"),"payroll");assert.equal(classifyQuestion("What could go wrong?"),"risk");assert.match(answerQuestion("Can I pay my team?",s),/110\.0%/)});
