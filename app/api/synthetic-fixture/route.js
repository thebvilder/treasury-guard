import {handleFixtureGet,handleFixturePost} from '../../../src/synthetic-fixture.mjs';
export const runtime='nodejs';
export const dynamic='force-dynamic';
export const maxDuration=60;
export async function GET(req){return handleFixtureGet(req);}
export async function POST(req){return handleFixturePost(req);}
