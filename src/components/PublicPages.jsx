import { CodeXml, ShieldCheck, ArrowRight } from "lucide-react";

const plans = [
  ["Free",0,"Explore practical engineering"],
  ["Starter",49,"Build a consistent practice habit"],
  ["Student",99,"Build skills for your first job"],
  ["Pro",199,"Prepare seriously for engineering roles"],
  ["Elite",299,"Invest in your engineering growth"],
];
const legal = {
  "/privacy": ["Privacy Policy", "Information and account data", "AI processing and resume data", "Retention and deletion", "Your privacy choices"],
  "/terms": ["Terms of Service", "Account responsibilities", "Acceptable use", "AI feedback and limitations", "Service availability"],
  "/refunds": ["Billing & Refunds", "Subscription terms", "Cancellation", "Refund eligibility"],
};
export default function PublicPages({path}) {
  const pricing = path === "/pricing";
  const policy = legal[path];
  return <div className="cl-public-extra codlumi-dark min-h-screen">
    <header><a href="/" className="flex items-center gap-2"><CodeXml size={22}/> Codlumi AI</a><a href="/">Back to home <ArrowRight size={14}/></a></header>
    <main>
      {pricing ? <>
        <div className="cl-extra-hero"><div className="cl-metal-steps" aria-hidden="true"><i/><i/><i/><i/></div><small> SIMPLE, TRANSPARENT PRICING </small><h1>Big ambitions. Small prices.</h1><p>Real engineering practice for every stage of your journey.</p><p>Proposed monthly plans · Paid subscriptions are not available yet.</p></div>
        <div className="cl-plan-grid">{plans.map(([name,price,description])=><article key={name} className={name==="Student"?"cl-plan featured":"cl-plan"}><h2>{name}</h2><p>{description}</p><div className="cl-plan-price">₹{price}<small> / month</small></div>{price===0?<a className="cl-extra-action" href="/">Explore Codlumi <ArrowRight size={14}/></a>:<button className="cl-extra-action" disabled>Coming soon</button>}<p>{price===0?"Explore available practice features.":"Planned paid tier. Usage allowances will be confirmed before launch."}</p></article>)}</div>
        <section className="cl-extra-faq"><h2>Frequently asked questions</h2>{[["Can I start for free?","You can explore the current application without purchasing a subscription."],["Can I buy a plan now?","No. Billing is not enabled."],["Does Codlumi guarantee a job?","No. It is a practice and learning tool."]].map(([q,a])=><details key={q}><summary>{q}</summary><p>{a}</p></details>)}</section>
      </>:policy?<><div className="cl-extra-hero"><ShieldCheck size={72}/><small>TRANSPARENCY & TRUST</small><h1>Your trust matters.</h1><p>Legal information and account responsibilities.</p></div><nav className="cl-legal-nav">{Object.entries(legal).map(([url,[label]])=><a key={url} href={url} aria-current={url===path?"page":undefined}>{label}</a>)}</nav><section className="cl-extra-faq"><h2>{policy[0]}</h2><p>Draft outline — not a published policy. Final terms require review before public launch.</p>{policy.slice(1).map(label=><details key={label}><summary>{label}</summary><p>Policy wording pending verification and approval.</p></details>)}</section></>:<div className="cl-extra-hero cl-not-found"><CodeXml size={110}/><small>ERROR 404 · PAGE NOT FOUND</small><h1>Even great engineers get lost.</h1><p>The page you requested could not be found.</p><a className="cl-extra-action" href="/">Back to home <ArrowRight size={16}/></a></div>}
    </main><footer><span>Codlumi AI · Built for engineers.</span><nav><a href="/pricing">Pricing</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href="/refunds">Billing & refunds</a></nav></footer>
  </div>;
}
