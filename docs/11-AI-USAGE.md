# RentTrack: AI Usage and Prompting Documentation

**Course:** AI-Driven Software Engineering, BSCS-4A, Naga College Foundation
**Project:** RentTrack, a vendor and unit management system for a single property office
**Development period:** December 10 to December 15, 2026
**Testers:** John Kent Molata and Joshua Pielago

## Chapter 1. Introduction

This document records how the group used artificial intelligence (AI) tools to plan, build, test and document
RentTrack. It lists the tools used, the actual prompts given, the purpose of each prompt, a summary of what the AI
produced, and the corrections the group required before an output was accepted. It also explains how the group
checked that the generated code worked as intended.

The group treated the AI as a developer that works under instruction. The group wrote the requirements and design,
gave every instruction, reviewed every output on the running system, and rejected or redirected any output that
did not match the requirements or the group's standard of quality. No AI output was accepted without review.

## Chapter 2. AI Tools Used

| Tool | Used for |
|---|---|
| Claude Code (Anthropic), cloud session | Writing the application code, database migrations, automated tests and project documents; running the tests; deploying fixes |
| Google Docs and Google Drive connectors of Claude | Creating and formatting the QA Test Plan and the User Guide as Google Docs |
| Playwright and Vitest (not AI, used to verify AI output) | Automated end to end, unit and responsive testing |

<!-- If the group also used other AI tools (for example ChatGPT or Gemini) for the proposal or the design files, add them to this table. -->

## Chapter 3. Methodology

### 3.1 Preparation by the group

Before any code was generated, the group prepared a handover package for the AI. It contained the screen designs
(`ui/*.dc.html`), the system workflow (`docs/03-SYSTEM-WORKFLOW.md`), the screen inventory, the database seed with
synthetic data, the acceptance tests, a list of known gaps and decisions, and a `CLAUDE.md` file of rules. The rules
set firm limits that the AI had to follow, for example: no paid services, no payment processing, synthetic data
only, an append only ledger, server side access control, and an audit record for every write.

### 3.2 Development cycle

The work followed ten milestones (M0 to M9) defined by the group in `docs/01-SETUP-GUIDE.md`. Each milestone
followed the same cycle:

1. The group instructed the AI to build the milestone.
2. The AI wrote the code and ran the acceptance tests for that milestone.
3. The group reviewed the result on the local or live system and gave corrections.
4. The AI applied the corrections, re-ran the tests and committed the change to the repository.
5. A milestone was closed only when all of its acceptance tests passed.

The repository history (29 commits from December 11 to December 15, 2026) shows this cycle, with each correction
recorded in `docs/DECISIONS.md`.

## Chapter 4. Prompt Log

The prompts below are quoted exactly as typed during the session, including typing errors, so that the record is
authentic. A clarified meaning is given where the original is hard to read. The complete list of all 56 prompts is
in Appendix A.

### 4.1 Planning and setup

| No. | Actual prompt | Purpose | AI output | Group's correction or decision |
|---|---|---|---|---|
| 1 | (Uploaded the handover file `RentTrack-ClaudeCode-Handover.zip`) | Give the AI the full requirements and design | Read all documents, chose the stack (Next.js, PostgreSQL), recorded it in `docs/DECISIONS.md`, built M0 and M1 | Group confirmed the stack fit the free and local constraints |
| 3 | "yes, continue with M2, also this will developnent will push throighuntil, web app deployment" | Set the scope: build up to a live deployment | Built M2 units and leases | Group extended the target from local only to a live web app |
| 8 | "can we get a shortcvut the msain functions only because we are runnning ou8t of tokens, remikve tge iverrude fir bannd vendor ..." | Reduce scope to the main functions | Proposed a reduced plan | Group removed the override for banned vendors and asked for a simpler build to limit testing risk |
| 10 | "yes just for ythre vendor but still a web app now do we hwve to feploy it or you check it locally" | Decide how the vendor mobile view and deployment are handled | Explained local checking and deployment options | Group decided the mobile layout applies to the vendor portal only, and chose to deploy |

### 4.2 Deployment

| No. | Actual prompt | Purpose | AI output | Group's correction or decision |
|---|---|---|---|---|
| 11, 14 | [database connection string removed] | Connect the live database (Neon) | Configured the deployment on Render with the database | Group created the Neon and Render accounts and entered the secrets |
| 15 | "whu sy==ius there a httops message thsats sp unprofessional" (Why is there an https message? It is unprofessional.) | Remove a technical message shown to users | Removed the security note under the Log in button | Group rejected the wording as unprofessional |
| 16 | "hiw abut a new user looking for a unit" | Check the flow for a visitor with no account | Made visitors land on the Available Units page, with links to the units and to Apply on the login page | Group added this user scenario |

### 4.3 Design and user interface

| No. | Actual prompt | Purpose | AI output | Group's correction or decision |
|---|---|---|---|---|
| 18 | "can i jjst say that bthe fonts or textx placements looks so out of place and crowded and messy can we use ui uindesigm techniwues to make this wb app more pleasimng" | Improve the visual quality | Applied a spacing, type and layout system | Group judged the first output crowded and messy and required a redesign |
| 19 | "did nyou fic all the desugns in all of the inrefaces, if youll do do it i agenral waybif its possible ..." | Apply the redesign to every screen | Moved the styles into shared rules in `app/rt.css` | Group required consistency across all interfaces |
| 21 | "https://renttrack-qqmq.onrender.com recheck the ui nfor any erros first beofr anything else" | Check the live site for errors | Checked every page of the live site | Group required a live check before any new work |

### 4.4 Feature corrections

| No. | Actual prompt | Purpose | AI output | Group's correction or decision |
|---|---|---|---|---|
| 22 | "... dows nforg9tpassword actually works both ways each of them have you checked already mwke sure no dead state or like blan buttons ..." | Verify password reset for vendors and staff | Tested both flows | Group required that no button leads to a dead state |
| 24, 25 | "can we skip the brevo its not working" / "yes build the on screen reset links" | Replace a failing email service | Made email optional; password reset links are shown on screen for the office to give to the user | Group decided on this approach after the email provider failed |
| 35 | "all of them arr rerwuired and why dies aurthireuxarion letter and representative ud, can we like make it simpke or less messy" | Simplify the application form | Proposed removing the representative option | Group chose to remove applying on behalf of the owner |
| 36 | "please formal mot optional, upload if uou have it t sounds so casual ..." | Make wording formal | Rewrote the labels in formal language | Group rejected casual wording such as "upload if you have it" |
| 37, 38 | "... can we crate a processor a sub like journey of process, then for the selfie just pure selfie no holding the id" / "yes fix the ID wording, also for the selfie use the camera no upload option only tske sa photo" | Improve identity capture | Split the ID into front and back steps; the selfie uses the camera only | Group required a camera only selfie without the ID in hand |
| 39 | "when the user nedds fixing their infor does in theadmi side be able to change it actually did you ytesy it ..." | Check if staff can correct vendor details | Reported that staff had no edit function | Group identified the gap and asked whether it had been tested |
| 45 | "the system should also shiw the name used in bynthe user vs whats in then system" | Show typed values beside the stored record | Added a side by side comparison for staff | Group specified the comparison layout |
| 46 | "fields cannot be empty it must be requiree to avoid ntat email scamrio" | Prevent incomplete records | Made the fields required | Group set the rule to prevent misuse of empty fields |
| 48 | (Quoted the AI's note that staff have no Edit button) "obviously vadd it or elkse will they be able to chsmnge that when the client went to the office" | Add the missing staff edit function | Built Edit details for the property office and compliance staff, with audit records | Group rejected leaving the gap open in the User Guide |
| 52 | "remove 5 thungs to fix and the note thingat the bpttom of the password rule,oits s causal unprofessional" | Remove informal messages from the form | Removed the counter and the note; errors are shown at each field instead | Group judged both elements unprofessional |

### 4.5 Documentation and quality assurance

| No. | Actual prompt | Purpose | AI output | Group's correction or decision |
|---|---|---|---|---|
| 26 | "... can we now create a test plan to check if the system all feautures are working propelry qa you know for three memebrs ..." | Create a QA test plan for three testers | Wrote the QA Test Plan | Group assigned the testers and required a disclaimer for sharing reset links outside the system |
| 29 | "can you make it more formal remve the unncesarybsteps nr tips you nknow keep it concise ..." | Improve the tone of the plan | Removed tips and casual text | Group required a formal and concise document |
| 31, 32 | "not med but gdocs" / "make it all black why is it blue formal arial 12" | Set the format of the documents | Created Google Docs in black Arial 12 | Group set the format standard |
| 47 | "no just create adocs that descrivbes the feauturesw functio so the user can u nderstand ... step by stepgranular levelmgdcos" | Write a user guide for every role | Wrote the User Guide as a Google Doc | Group defined the content and level of detail |
| 49 | "in the user guide can you divide it into three erson liek this part explore this for Justen, Khurt, Joshua ..." | Divide the guide among the testers | Added a section divider for each tester | Group assigned the sections and corrected the tester names |
| 53 | "uodatw the docs of the  functional test pan and make nthe step step byste0p and well clear not just vague ..." | Make the test steps precise | Rewrote every test as numbered steps and added the demo accounts | Group rejected vague steps |
| 54 | (Pasted the teacher's final project announcement) "can we do auto,aric tstng to complete all of this and fix al the bugs once its found" | Meet the final requirements | Wrote responsive and live tests, found and fixed layout bugs on phones, produced the Testing Report | Group directed automatic testing against the announcement checklist |
| 56 | "yes make both the erd and ai doc ..." | Produce the ERD and this document | Wrote `docs/12-ERD.md`, `docs/erd.png` and this document | Group set the formal manuscript style |

## Chapter 5. Corrections and Improvements Made by the Group

The table summarizes the main points where the group rejected or changed an AI output.

| Area | AI output as first produced | Group's correction | Result |
|---|---|---|---|
| Visual design | Crowded screens with misplaced text | Required a redesign using UI design principles across all screens | Shared spacing and type system in `app/rt.css` |
| Professional tone | Technical https message; casual labels such as "upload if you have it"; a "5 items left to fix" counter and an informal note | Required formal wording and removal of informal elements | Formal labels; errors shown at each field |
| Email reset | Password reset by email through a third party provider | Provider failed; group chose on screen reset links | Reset works without a paid or external service |
| Application form | Representative option with an authorization letter and extra uploads | Removed the representative path and simplified uploads | Shorter form with only required documents |
| Identity capture | Single ID upload and a selfie holding the ID | ID in front and back steps; selfie by camera only | Clearer and more secure capture |
| Staff editing | No way for the office to correct a vendor's details | Required an Edit details function | Office can correct details with an audit record |
| Duplicate check | Match result without context | Required typed and stored values side by side | Staff can compare before deciding |
| Documents | Informal test plan with vague steps and blue text | Formal, black Arial 12, numbered steps, split among three testers | QA Test Plan and User Guide ready for testers |
| Phone layout | Dashboard and finance screens overflowed on phones | Group directed automatic responsive testing | Layout fixed; 102 of 102 page views pass |

## Chapter 6. Evaluation and Verification of AI Output

The group did not rely on the AI's own statement that something worked. Each output was checked in the following
ways:

1. **Acceptance tests.** Every milestone has written acceptance tests in `docs/07-ACCEPTANCE-TESTS.md`. A milestone
   was not closed while any test failed.
2. **Automated tests.** The final run passed 22 of 22 unit tests (Vitest) and 134 of 134 end to end tests
   (Playwright), including 27 responsive tests on phone, tablet and desktop sizes. Results are in
   `docs/10-TESTING-REPORT.md` and `docs/test-evidence/`.
3. **Live checks.** The group opened the live site after each deployment and reported problems directly (prompts
   15, 18, 21 and 22). A read only smoke test of the live site passed 11 of 11 checks.
4. **Functional Test Plan.** The 74 plan cases were executed by automated browser tests (tests/e2e/ftp.spec.ts and the feature specs linked in tools/ftp_map.json). The run found four defects, three of which were fixed in the app and retested. John Kent Molata and Joshua Pielago review and sign the results in docs/15-FUNCTIONAL-TEST-RESULTS.md.
5. **Rule checks.** The group compared outputs with the rules in `CLAUDE.md`, for example that the word "banned"
   is never shown to applicants and that no payment method field exists.
6. **Code review of decisions.** Each change made by the AI is recorded in `docs/DECISIONS.md` with its reason, so
   the group could trace and question it.

## Chapter 7. Records of AI Interaction

1. The full session transcript of the Claude Code session is kept by the group as the primary record.
2. The git history of https://github.com/Ken-Molata/rentrack shows every change the AI made and when.
3. `docs/DECISIONS.md` lists each decision and correction.
4. Screenshots of the chat and of the application are attached in the submission folder.

## Chapter 8. Conclusion

AI greatly reduced the time needed to write code, tests and documents. It did not replace the group's judgment.
The AI's first outputs were often correct in function but wrong in tone, layout or fit to real office work. These
problems were found by the group through review of the live system, and corrected by clear instructions. The group
learned that the quality of AI output depends on precise requirements, firm rules, and verification by tests and
by people.

## Appendix A. Complete Prompt Log

All prompts typed during the Claude Code session, in order, quoted exactly. Database connection strings are removed
for security.

| No. | Date and time (UTC) | Prompt |
|---|---|---|
| 1 | 2026-12-10 12:57 | (Uploaded the handover file RentTrack-ClaudeCode-Handover.zip) |
| 2 | 2026-12-11 03:28 | resume |
| 3 | 2026-12-11 03:59 | yes, continue with M2, also this will developnent will push throighuntil, web app deployment |
| 4 | 2026-12-11 05:30 | resume, remembre the dewvelopment is up tgrough web app live deployment |
| 5 | 2026-12-11 05:42 | repo is setyup, do it then proceed |
| 6 | 2026-12-11 06:06 | il set up the repo connect me |
| 7 | 2026-12-11 06:07 | https://github.com/Ken-Molata/rentrack |
| 8 | 2026-12-11 10:56 | can we get a shortcvut the msain functions only because we are runnning ou8t of tokens, remikve tge iverrude fir bannd vendor also explain what you eand by hine kayout and yesr notifustion sotre their own link, i nmean shortcut because of the ntestimg and bug you know we ca affrod to overcompikcate things |
| 9 | 2026-12-11 10:59 | phine design what |
| 10 | 2026-12-11 11:00 | yes just for ythre vendor but still a web app now do we hwve to feploy it or you check it locally |
| 11 | 2026-12-11 11:07 | [database connection string removed] |
| 12 | 2026-12-11 11:08 | no do it itsust a demo project |
| 13 | 2026-12-11 11:15 | secret is added,  what to do here |
| 14 | 2026-12-11 11:16 | ths s the the one i asted there in neo and ht this [database connection string removed] |
| 15 | 2026-12-11 11:18 | whu sy==ius there a httops message thsats sp unprofessional |
| 16 | 2026-12-11 11:21 | hiw abut a new user looking for a unit |
| 17 | 2026-12-11 11:24 | ok now continue with M9 |
| 18 | 2026-12-11 11:36 | can i jjst say that bthe fonts or textx placements looks so out of place and crowded and messy can we use ui uindesigm techniwues to make this wb app more pleasimng |
| 19 | 2026-12-11 11:42 | did nyou fic all the desugns in all of the inrefaces, if youll do do it i agenral waybif its possible so it doesnt burntoo manytokens |
| 20 | 2026-12-11 11:48 | can you now live check the app based on what we buolt in the sytem worldflow and any addutun that i made you can dic that |
| 21 | 2026-12-11 11:49 | https://renttrack-qqmq.onrender.com recheck the ui nfor any erros first beofr anything else |
| 22 | 2026-12-11 12:02 | so ejat if theres a represntative we said its like the owner how does the system process this way also why is there so manu requirements like dti why is it so many permit to upload /  dows nforg9tpassword actually works both ways each of them have you checked already mwke sure no dead state or like blan buttons that doesnt refekct in bith ends |
| 23 | 2026-12-11 12:10 | shiuld i ckick get a deo ij brevo byutton |
| 24 | 2026-12-11 12:17 | can we skip the brevo its not working |
| 25 | 2026-12-11 12:17 | yes build the on screen reset links |
| 26 | 2026-12-11 12:23 | are we all resolved and if yes can we now create a test plan to check if the system all feautures are working propelry qa you know for three memebrs justen, khirt, and pielago / the copy link via, how cam they give it vua phone message outside the system make sur eto clsrify and discalimer mesaage |
| 27 | 2026-12-11 12:27 | are we done |
| 28 | 2026-12-11 12:28 | how do i reset the demo data after qa |
| 29 | 2026-12-11 12:29 | can you make it more formal remve the unncesarybsteps nr tips you nknow keep it concise part 1 Tester Justen just liek thst |
| 30 | 2026-12-11 12:30 | whats th4e difrfernece between demo data and then the qactual |
| 31 | 2026-12-11 12:31 | not med but gdocs |
| 32 | 2026-12-11 12:33 | make it all black why is it blue formal arial 12 |
| 33 | 2026-12-11 12:35 | i not saying like an app test to see 9f all apps works and feautures |
| 34 | 2026-12-11 17:56 | why all of them are requireed tho also hpw does the syste works if the user clcks the apply as reprsemtative pf the wner how does the syste, process the application doesthe staff or admin has some feaututres to deal with it |
| 35 | 2026-12-11 18:05 | all of them arr rerwuired and why dies aurthireuxarion letter and representative ud, can we like make it simpke or less messy |
| 36 | 2026-12-11 18:14 | please formal mot optional, upload if uou have it t sounds so casual, what im sayig is the authixation and reresenativei dis in on eupload field i wanrtr it to be removed isnit okay or ideal |
| 37 | 2026-12-11 18:17 | you have the first which is issued id but yu only allowmoneupload can we crate a processor a sub like journey of process, then for the selfie just pure selfie no holding the id |
| 38 | 2026-12-11 18:24 | yes fix the ID wording, also for the selfie use the camera no upload option only tske sa photo |
| 39 | 2026-12-11 18:30 | when the user nedds fixing their infor does in theadmi side be able to change it actually did you ytesy it / same it with the id upload istead of uplosd it should be take a phtot only |
| 40 | 2026-12-11 18:37 | what i mean is when the user wants to file for a iinfo chamhe can the admin acceprm or verifynbefre allowing it |
| 41 | 2026-12-11 18:45 | but we have like an autromatching right s and then what the user subitted is fetched by the system and matches whats in the reocrds if its matches usg the permit numer and name  then it will display the two with on on the ledt sude is user submission or soemth8mh then on the right side is the fetched fort hedatabas efo the syste, if theres matches but if jo matches theres record that matyches or siethung then the staff can approve |
| 42 | 2026-12-11 18:45 | [Request interrupted by user] |
| 43 | 2026-12-11 18:45 | but we have like an autromatching right s and then what the user subitted is fetched by the system and matches whats in the reocrds if its matches usg the permit numer and name  then it will display the two with on on the ledt sude is user submission or soemth8mh then on the right side is the fetched fort hedatabas efo the syste, if theres matches but if jo matches theres record that matyches or something, will it be om admin or on staffside this interface whuch the best |
| 44 | 2026-12-11 18:48 | what details does thr system uses as a uniwue search query for thr auto match |
| 45 | 2026-12-11 18:50 | the system should also shiw the name used in bynthe user vs whats in then system |
| 46 | 2026-12-11 18:55 | fields cannot be empty it must be requiree to avoid ntat email scamrio |
| 47 | 2026-12-11 19:00 | no just create adocs that descrivbes the feauturesw functio so the user can u nderstand what this si for what data were a re fpimg to fill and a little explaantion or mguide for all the users, the vendor, the staff, the admin the sign up the rules like the no paym,ent or upload proof then the the note says on the rorprty office to doble check the payment all fo that are all explained in a well comrpehesve, well detsiled step by stepgranular levelmgdcos |
| 48 | 2026-12-11 19:04 | One gap the guide exposes: in two places it tells people to "contact the property office" to change a typed detail, or their business name or owner. As we found earlier, staff have no Edit button in RentTrack yet, so the office can't actually make that change in the system. If you add that Edit later, I'll update these two lines. obviously vadd it or elkse will they be able to chsmnge that when the client went to the office |
| 49 | 2026-12-11 19:21 | in the user guide can you divide it into three erson liek this part explore this for Justen, Khurt, Joshua just the name notoehr explanation or what |
| 50 | 2026-12-11 19:26 | wheres the qa verisom cointerpart pf this |
| 51 | 2026-12-11 19:27 | yes all the updated |
| 52 | 2026-12-11 19:37 | remove 5 thungs to fix and the note thingat the bpttom of the password rule,oits s causal unprofessional |
| 53 | 2026-12-11 19:42 | uodatw the docs of the  functional test pan and make nthe step step byste0p and well clear not just vague / therese like the seededd data can you give me all the credentials os that we can useit furmg login |
| 54 | 2026-12-15 01:53 | (Pasted the teacher's final project announcement in full) can we do auto,aric tstng to complete all of this and fix al the bugs once its found |
| 55 | 2026-12-15 02:13 | do you havcw to list the erd is it neccessary hw about the ai doc what are you going to put i  there |
| 56 | 2026-12-15 02:14 | yes make both the erd and ai doc make sure that i was involved throgjout an di fixed all youe outputs absedon our convo now do it co ncise an well detaoe;d and formsl and make sure it looks like manuscript alomost ,ade by a college studnet no e,dashes or whatsover |
