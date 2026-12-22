import {validateGeneratedJavaArtifact} from "./generatedJavaContract.mjs";
import {validateJavaBehaviorManifest} from "./javaBehaviorContract.mjs";
const difficulties=["beginner","intermediate","advanced"];
export function buildGeneratedJavaPrompt(difficulty){
 if(!difficulties.includes(difficulty)) throw new Error("Invalid difficulty");
 return `Generate one original ${difficulty} Java 21 debugging assessment.
 Use exactly 2 or 3 compact Java source files, no packages or external dependencies.
 Main must read stdin and write deterministic stdout, without prompts.
 Include realistic functional bugs in starter code; both versions must compile.
 No networking, filesystem access, subprocesses, reflection or nondeterministic behavior.
 Include 2 to 8 behavioral cases, with at least one exposing a starter bug.
 Return only JSON with this shape:
 {"title":"short title","description":"problem description","instructions":["requirement"],"artifact":{"version":1,"runtime":"java21","starterFiles":{"Main.java":"source","Helper.java":"source"},"referenceFiles":{"Main.java":"correct source","Helper.java":"correct source"},"tests":[{"id":"caseOne","description":"public behavior"}]},"manifest":{"protocol":"console-v1","entryClass":"Main","cases":[{"id":"caseOne","stdin":"input","expectedStdout":"exact output"}]}}
 Use matching filenames and test IDs. Keep each source under 12000 characters and each input/output under 4096 characters. Never reveal solutions or hidden test values in public descriptions or instructions.`;
}
export function validateGeneratedJavaResponse(input,difficulty){
 if(!difficulties.includes(difficulty)||!input||typeof input.title!=="string"||!input.title.trim()||input.title.length>120||typeof input.description!=="string"||!input.description.trim()||input.description.length>2000||!Array.isArray(input.instructions)||input.instructions.length<1||input.instructions.length>8||input.instructions.some(s=>typeof s!=="string"||!s.trim()||s.length>500)) throw new Error("Invalid generated metadata");
 const artifact=validateGeneratedJavaArtifact(input.artifact);
 const manifest=validateJavaBehaviorManifest(input.manifest);
 const ids=new Set(artifact.tests.map(t=>t.id));
 if(!Object.hasOwn(artifact.starterFiles,manifest.entryClass+".java")||manifest.cases.length!==ids.size||manifest.cases.some(c=>!ids.has(c.id))) throw new Error("Manifest mismatch");
 return {metadata:{title:input.title,description:input.description,instructions:[...input.instructions],technology:"java",difficulty},artifact,manifest};
}
