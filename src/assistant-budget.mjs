// Durable global daily cap, shared across server instances. No question, wallet, or identity is stored.
export async function claimDemoBudget(sql,limit=20){
 if(!Number.isInteger(limit)||limit<1||limit>40)return false;
 await sql.query('CREATE TABLE IF NOT EXISTS assistant_daily_budget (day date PRIMARY KEY, requests integer NOT NULL CHECK (requests >= 0))');
 const rows=await sql.query(`INSERT INTO assistant_daily_budget(day,requests) VALUES ((now() AT TIME ZONE 'UTC')::date,1)
 ON CONFLICT(day) DO UPDATE SET requests=assistant_daily_budget.requests+1 WHERE assistant_daily_budget.requests < $1 RETURNING requests`,[limit]);
 return rows.length===1;
}
