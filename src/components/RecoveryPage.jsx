import { CodeXml, ShieldAlert, CloudOff, Clock, AlertTriangle, RefreshCw } from "lucide-react";
const variants = {
 "404":[CodeXml,"Page not found","Even great engineers get lost.","The requested page could not be found."],
 "403":[ShieldAlert,"Access denied","This area is restricted.","Your account may not have permission to access this resource."],
 "500":[AlertTriangle,"Unexpected error","Something went wrong.","Try again later. Avoid resubmitting work if its status is uncertain."],
 "429":[Clock,"Rate limit","Give it a moment.","Wait before trying again. Your request may be subject to usage limits."],
 "503":[AlertTriangle,"Service unavailable","Temporarily unavailable.","The service cannot handle this request right now."],
 offline:[CloudOff,"Offline","You're offline.","Check your internet connection before retrying."],
 expired:[ShieldAlert,"Session expired","Sign in again.","Your session has expired. Return to the home page to sign in."]
};
export default function RecoveryPage({kind="404",onRetry}) {
 const [Icon,label,title,description]=variants[kind]||variants["404"];
 return <section className="cl-extra-hero cl-not-found cl-recovery" role="region" aria-label={label}>
 <Icon size={100} aria-hidden="true"/><small>{kind.toUpperCase()} · {label.toUpperCase()}</small><h1>{title}</h1><p>{description}</p>
 <div className="cl-recovery-actions"><a className="cl-extra-action" href="/">Back to home</a>{onRetry&&kind!=="403"&&kind!=="404"&&kind!=="expired"&&<button type="button" className="cl-extra-action" onClick={onRetry}><RefreshCw size={16}/> Try again</button>}</div>
 </section>;
}
