import { useState } from "react";
import { LayoutDashboard, Users, CreditCard, Receipt, Activity, ShieldCheck, Settings, Megaphone, LifeBuoy } from "lucide-react";

const sections = [
 ["Overview",LayoutDashboard],["Users",Users],["Subscriptions",CreditCard],
 ["Transactions & refunds",Receipt],["Expenses",Receipt],["Platform health",Activity],
 ["Plans & coupons",Settings],["Announcements",Megaphone],["Support",LifeBuoy],
 ["Abuse prevention & audit",ShieldCheck]
];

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
    <section><h3>Revenue and expenses</h3><p>No financial data connected.</p></section>
    <section><h3>Recent transactions</h3><p>Payment processing is not enabled.</p></section>
    <section><h3>Platform health & AI usage</h3><p>Monitoring integration pending. No health status inferred.</p></section>
   </>:<section><h3>{section} management</h3><p>This module requires authenticated founder access and a dedicated server-side API. No actions or records are available in this preview.</p></section>}
   </main>
  </div>
 </div>;
}
