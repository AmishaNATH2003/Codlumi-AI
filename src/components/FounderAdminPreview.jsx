import { useState } from "react";
import { LayoutDashboard, Users, CreditCard, Receipt, Activity, ShieldCheck, Settings, Megaphone, LifeBuoy } from "lucide-react";

const sections = [
 ["Overview",LayoutDashboard],["Users",Users],["Subscriptions",CreditCard],
 ["Transactions & refunds",Receipt],["Expenses",Receipt],["Platform health",Activity],
 ["Plans & coupons",Settings],["Announcements",Megaphone],["Support",LifeBuoy],
 ["Abuse prevention & audit",ShieldCheck]
];

const analytics = [
 ["Revenue & expenses","line","Monthly revenue and operating costs"],
 ["Net operating result","bar","Revenue less recorded expenses"],
 ["User acquisition","line","New registrations and active users"],
 ["Subscription distribution","donut","Free, Starter, Student, Pro and Elite"],
 ["Conversion funnel","funnel","Registered users → paid subscribers"],
 ["Subscription retention","line","Renewals and cancellations"],
 ["AI feature usage","bar","Assessments, interviews, coach and evaluations"],
 ["AI & sandbox costs","bar","Provider usage and execution costs"],
 ["Platform reliability","line","Request latency and error rates"],
 ["Execution outcomes","donut","Successful, failed and timed-out jobs"],
 ["Refunds & transactions","bar","Payments and refunds by period"],
 ["Practice engagement","heatmap","Completed practice activity by day"]
];
function AnalyticsPlaceholder({title,type,description}) {
 return <article className="cl-founder-chart"><h3>{title}</h3><p>{description}</p><div className="cl-founder-chart-empty" role="img" aria-label={title+": no connected data"}><svg viewBox="0 0 300 110" aria-hidden="true">{type==="donut"?<circle cx="150" cy="55" r="38" fill="none" stroke="#36363e" strokeWidth="15"/>:type==="heatmap"?Array.from({length:84},(_,i)=><rect key={i} x={16+Math.floor(i/7)*23} y={5+i%7*15} width="12" height="12" rx="2" fill="#303038"/>):type==="funnel"?[240,180,120,60].map((w,i)=><rect key={i} x={(300-w)/2} y={i*26+4} width={w} height="19" rx="3" fill="#303038"/>):<>{[15,40,65,90].map(y=><path key={y} d={`M20 ${y} H285`} stroke="#303038" strokeDasharray="4 4"/>)}<path d="M20 10 V100 H285" stroke="#50505a" fill="none"/></>}</svg><span>No data connected</span></div></article>;
}

// Design-only component. Intentionally not registered in application routes.
// Never fetch privileged data here until server-side authorization is implemented.
export default function FounderAdminPreview() {
 const [section,setSection]=useState("Overview");
 return <div className="cl-founder-preview">
  <header><h1>Codlumi AI · Founder console</h1><p>Design preview only — no live data or administrative access.</p></header>
  <div className="cl-founder-layout">
   <nav aria-label="Founder console preview">{sections.map(([name,Icon])=><button key={name} type="button" aria-pressed={section===name} onClick={()=>setSection(name)}><Icon size={17}/>{name}</button>)}</nav>
   <main><h2>{section}</h2>
   {section==="Overview"?<>
    <div className="cl-founder-metrics">{["Total revenue","Paid subscribers","Registered users","Operating expenses","Net revenue less expenses","Conversion rate"].map(label=><article key={label}><p>{label}</p><strong>—</strong><small>Not connected</small></article>)}</div>
    <section><h3>Business & platform analytics</h3><p>Chart layouts only. Metrics and date filters require verified data sources.</p><div className="cl-founder-analytics">{analytics.map(([title,type,description])=><AnalyticsPlaceholder key={title} title={title} type={type} description={description}/>)}</div></section>
    <section><h3>Recent transactions</h3><p>Payment processing is not enabled.</p></section>
    <section><h3>Platform health & AI usage</h3><p>Monitoring integration pending. No health status inferred.</p></section>
   </>:<section><h3>{section} management</h3><p>This module requires authenticated founder access and a dedicated server-side API. No actions or records are available in this preview.</p></section>}
   </main>
  </div>
 </div>;
}
