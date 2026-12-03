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
