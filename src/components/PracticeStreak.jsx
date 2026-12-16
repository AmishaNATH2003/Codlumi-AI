import { useEffect, useState } from "react";
import { Flame } from "lucide-react";
import { supabase } from "../lib/supabase";
import { calculateStreaks } from "../utils/streaks";

export default function PracticeStreak() {
  const [state,setState] = useState({loading:true});
  const [retry,setRetry] = useState(0);
  useEffect(()=>{
    let cancelled=false;
    async function load(){
      try {
        const rows=[];
        for(let offset=0;;offset+=500){
          const {data,error}=await supabase.from("codlumi_verified_activity").select("kind,completed_at").order("completed_at",{ascending:true}).order("proof_id",{ascending:true}).range(offset,offset+499);
          if(error) throw error;
          rows.push(...data);
          if(data.length<500) break;
        }
        if(!cancelled) setState({rows});
      } catch { if(!cancelled) setState({error:true}); }
    }
    load();
    return ()=>{cancelled=true;};
  },[retry]);
  if(state.loading) return <section className="cl-streak" aria-busy="true">Loading verified practice activity…</section>;
  if(state.error) return <section className="cl-streak">Practice activity unavailable. <button className="cl-button-secondary" onClick={()=>{setState({loading:true});setRetry(n=>n+1);}}>Retry</button></section>;
  const s=calculateStreaks(state.rows);
  const weekday = new Date(s.days[0].date+"T00:00:00Z").getUTCDay();
  return <section className="cl-streak" aria-label="Verified practice activity">
    <div className="cl-streak-heading"><Flame size={22}/><h2>Practice streak</h2></div>
    <div className="cl-streak-stats">{[["Current streak",s.current],["Longest streak",s.longest],["Active days",s.activeDays]].map(([label,n])=><div key={label}><span>{label}</span><strong>{n} <small>days</small></strong></div>)}</div>
    <div className="cl-streak-week">{s.week.map(day=><div key={day.date}><span>{new Date(day.date+"T00:00:00Z").toLocaleDateString("en",{weekday:"short",timeZone:"UTC"})}</span><span className={day.count?"done":""} aria-label={day.date+": "+day.count+" completions"}>{day.count?"✓":"·"}</span></div>)}</div>
    <h3>Practice contributions</h3>
    <p className="cl-muted text-xs">Verified assessment activity · Last 365 days</p>
    <div className="cl-heatmap-scroll" tabIndex={0} aria-label="Scrollable annual activity chart"><div className="cl-heatmap">{Array.from({length:weekday},(_,i)=><span key={"blank"+i}/>)}{s.days.map(day=><span key={day.date} data-level={Math.min(day.count,4)} title={day.date+": "+day.count+" completions"} aria-label={day.date+": "+day.count+" completions"}/>)}</div></div>
    <div className="cl-heatmap-legend">Less {[0,1,2,3,4].map(n=><span key={n} data-level={n}/>)} More</div>
    {!s.activeDays && <p className="cl-muted text-sm">Complete a verified assessment to start your streak.</p>}
  </section>;
}
