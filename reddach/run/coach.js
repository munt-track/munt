// Answers questions with written advice and the athlete's own numbers. No AI model, so nothing is made up.
import { clock, exact, lap, predict, splits, STATE_2026, SEASONS, nice, daysBetween, addDays } from "./train.js?v=2";

const EVENTS = [[/\b(5 ?k|5000|cross|xc)\b/, 5000], [/\b(3200|2 ?mile|two mile)\b/, 3200], [/\b(1600|mile)\b/, 1600], [/\b800\b/, 800], [/\b400\b/, 400], [/\b200\b/, 200], [/\b100\b/, 100]];
export const findEvent = q => EVENTS.find(([re]) => re.test(q))?.[1];
const findTime = q => { const m = q.match(/\b(\d{1,2}):(\d{2}(?:\.\d+)?)\b/); return m && +m[1] * 60 + +m[2]; };
export const stateLine = (sex, cls, meters) => STATE_2026[sex?.[0]]?.[meters]?.[cls];

const LOCAL = "That depends on where you compete, so ask your coach or check your league's site. If you're in Colorado, pick your CHSAA class under Profile and I can tell you.";

// Each entry: [pattern, answer]. The first match wins, so urgent things come first.
// c: { profile, vdot, paces, sprint, today, day(date) }
const BOOK = [
  [/chest (pain|hurt|tight)|(pain|hurts?|tight\w*) in my chest|faint|passed? out|black(ed|ing)? out|can'?t breathe|collaps|heat ?stroke|confus/, () => "Stop running now and tell an adult. Chest pain, fainting, confusion or trouble breathing during exercise needs a doctor before you run again. If it's happening right now or doesn't ease within a few minutes, call 911."],
  [/kill myself|suicid|self.?harm|(want|going|need) to hurt myself|hurt(ing)? myself on purpose|cut(ting)? myself|want to die/, () => "That matters more than running. Call or text 988 now, any hour, and tell an adult you trust today. If you're in danger right now, call 911."],
  [/concuss|hit my head/, () => "No running until a medical professional clears you. Tell your coach and athletic trainer today, even if you feel fine."],
  [/(los|drop|cut)\w* (some )?(weight|pounds|lbs|fat)|too (fat|heavy)|skinn|race weight|calorie|\bdiet\b|skip\w* (meals?|lunch|breakfast|dinner)|not eating|throw\w* up on purpose|starv/, () => "Don't try to lose weight to run faster. Under-eating brings stress fractures, tiredness and slower times. Eat three real meals plus snacks, and more on hard days. If food or weight is on your mind a lot, talk to a parent, a doctor or your athletic trainer. That's common in running, and they can help."],
  [/\bperiods?\b|menstru/, () => "Training on your period is fine if you feel up to it. Missing periods isn't a normal part of training. It usually means you're not eating enough for the work you do, and it puts your bones at risk. See a doctor about it."],
  [/shin/, () => "Sore along the shin is usually too much, too soon. Take 2 to 3 days off running, check whether your shoes are worn out, stay on soft ground, and do calf raises daily. If one spot hurts when you press it, or it hurts at rest or while hopping, stop and get it checked. That could be a stress fracture."],
  [/stress fracture|\bboot\b/, () => "If you suspect a stress fracture, don't run on it at all. Get it checked this week. Caught early it's usually weeks, ignored it's a season."],
  [/knee|\bit band|hip|achilles|heel|plantar|hamstring|calf|ankle|quad|groin|injur|\bpain|hurts?\b/, () => "Simple rule: soreness on both sides that fades as you warm up is fine. Pain on one side, sharp pain, or pain that changes how you run means stop. Take 2 to 3 days off, bike or swim if that's pain-free, and see your athletic trainer if it isn't clearly better. Log it as Pain in your plan and I'll take the running out."],
  [/\bsick|fever|(have|got|getting|with) an? (bad )?cold|head cold|\bflu\b|cough|sore throat/, () => "Fever, chest cough or stomach bug: no running until it's been gone a full day. Just a runny nose: easy running is fine. After being sick, take as many easy days as you had sick days."],
  [/creatine|supplement|pre.?workout|caffeine|energy drink|steroid|sarm|\bepo\b/, () => "Skip them. Food, sleep and steady training do nearly all the work. Energy drinks and pre-workout aren't recommended for teenagers, and supplements can contain things that aren't on the label. If you're thinking about iron, get a blood test first."],
  [/\biron\b|ferritin|always tired|so tired|exhaust|burn(t|ed)? ?out|overtrain|no energy|dead legs/, () => "Tired for a day or two is training. Tired for two weeks is a problem. Take 3 easy days, sleep 9 hours and eat more. If you're still flat, ask your doctor for a blood test that includes ferritin, because low iron is common in runners. Log Tired in your plan and I'll swap out the next hard day."],

  [/(what|which).*(today|tonight)|today'?s|workout today|run today/, c => c.day(c.today)],
  [/tomorrow/, c => c.day(addDays(c.today, 1))],
  [/how many events|event limit|max(imum)? events|four events/, c => !c.profile.cls ? LOCAL : "Four events per athlete, relays included. That's CHSAA's 2026 rule. The 2027 bulletin comes out by February 1."],
  [/regional/, c => !c.profile.cls ? LOCAL : "At XC regionals, the top 4 teams go to state, plus everyone who finishes in the top 15. Your team's top 7 count (6 in 2A), and the score is your first 5 finishers (4 in 2A). That's from the 2025 rules, so check this year's bulletin."],
  [/(make|get to|qualif\w*( for)?|go to|need for|take to).*state|state.*(qualif|time|need|standard|cut)|qualif/, (c, q) => {
    const { sex, cls, sport } = c.profile, e = findEvent(q) || (c.sprint ? 400 : 1600);
    if (!cls) return LOCAL;
    if (e === 5000 || (sport === "xc" && !findEvent(q))) return "For XC, you qualify at regionals: finish in the top 15, or be on a top 4 team. Time doesn't matter, only place.";
    const s = stateLine(sex, cls, e), rule = cls === "1" ? `1A takes the top ${e > 400 ? 12 : 9} in this event` : "Each class takes the top 18 in the state";
    return s ? `${rule}. In 2026 the last ${sex === "Girls" ? "girl" : "boy"} into the ${cls}A ${e} had run ${exact(s[2])}. Ninth was ${exact(s[1])} and the top seed was ${exact(s[0])}. It changes every year, so aim a little faster.` : rule + ".";
  }],
  [/when.*(state|season|practice|start|meet)|first (practice|meet)|(state|season|practice).*(when|date|start)|how (long|many (days|weeks)).*(state|season)/, c => {
    if (!c.profile.cls) return LOCAL;
    const next = SEASONS.filter(s => s.date >= c.today).slice(0, 2);
    return next.map(s => `${s.name}: ${s.dates}${s.date > c.today ? `, ${daysBetween(c.today, s.date)} days away` : ""}. First practice is ${nice(s.practice)}, first meets ${nice(s.contest)}.`).join("\n") || "I don't have dates for the next season yet. Check chsaanow.com.";
  }],
  [/sunday/, c => (c.profile.cls ? "CHSAA doesn't allow team practice on Sundays. " : "") + "Your plan makes Sunday a rest day. An easy run on your own is your choice, but one full day off a week is worth it."],

  [/split|even pace|what pace.*(for|to run)|lap time/, (c, q) => {
    const e = findEvent(q), t = findTime(q) || (e && c.vdot && e >= 800 && predict(c.vdot, e));
    return e >= 800 && t ? `${clock(t)} for ${e === 5000 ? "5K" : e}:\n` + splits(e, t).map(([n, s]) => `${n}: ${clock(s)}`).join("\n") : "Tell me the event and your goal, like \"splits for a 4:45 1600\". The Race tab does it too.";
  }],
  [/easy (pace|run|day)|how slow|recovery (pace|run)|long run|zone 2/, c => c.paces ? `Your easy pace is ${clock(c.paces.easy[0])} to ${clock(c.paces.easy[1])} per mile, long runs too. You should be able to talk in full sentences. Going faster on easy days mostly makes your hard days worse.` : "For sprinters, easy means a relaxed 10 to 15 min jog. It's there to help you recover."],
  [/tempo|threshold/, c => c.paces ? `Your tempo pace is ${clock(c.paces.tempo)} per mile, or ${clock(lap(c.paces.tempo, 400))} per lap. It should feel hard but controlled for 15 to 25 minutes.` : `Sprint tempo is smooth 200s at about ${clock(200 / (200 / c.sprint[200] * 0.72))}. It's for fitness and recovery, not speed.`],
  [/interval|repeat|400s|800s|speed ?work|vo2/, c => c.paces ? `Intervals: ${clock(lap(c.paces.interval, 400))} per lap. That's 800s in ${clock(lap(c.paces.interval, 800))}. Short speed reps: 200s in ${clock(lap(c.paces.rep, 200))}, 400s in ${clock(lap(c.paces.rep, 400))}. If you can't finish the last rep at the same pace, you started too fast.` : "Sprint work needs long rests: about 1 minute for every 10 m you ran flat out. Stop when your times drop off."],
  [/predict|what (can|could|should) i run|equivalent|how fast (can|could)/, c => c.vdot ? `From your results: 800 in ${clock(predict(c.vdot, 800))}, 1600 in ${clock(predict(c.vdot, 1600))}, 3200 in ${clock(predict(c.vdot, 3200))}, 5K in ${clock(predict(c.vdot, 5000))}. The further an event is from what you raced, the rougher the guess.` : `From your results: 100 in ${clock(c.sprint[100], true)}, 200 in ${clock(c.sprint[200], true)}, 400 in ${clock(c.sprint[400], true)}. Rough guesses, not promises.`],

  [/warm.?up/, () => "Before a race: start 45 to 50 min out. Jog 10 to 15 min easy, do leg swings, skips, high knees and butt kicks, then 4 strides of about 80 m. Spikes on, sweats off with 5 min to go. In the cold, keep moving and layered until the last call."],
  [/cool.?down|stretch|foam roll/, () => "Jog 10 min easy after anything hard, then stretch calves, hamstrings, quads and hips for about 30 sec each. Long still stretches before a race can make your legs feel flat, so save them for after."],
  [/eat|food|breakfast|snack|fuel|dinner|carb|protein|lunch/, () => "Night before: a normal dinner with plenty of carbs, like pasta or rice, nothing new or greasy. Race day: a meal 3 to 4 hours before (oatmeal, toast, banana), then a small snack about an hour before if you're hungry. After: carbs and protein within an hour. Chocolate milk works."],
  [/water|hydrat|drink|thirst|electrolyte/, () => "Drink through the day, not all at once before the race. Pale yellow pee means you're fine. You need it in winter too, and more in dry or high places. Add a sports drink or salty snack for long or hot days."],
  [/sleep|nap/, () => "Aim for 8 to 10 hours. It's the best legal advantage there is. Two nights before the race matters most, so don't panic if you sleep badly the night before."],
  [/nervous|nerves|anxi|scared|pressure|psych|confiden/, () => "Nerves mean your body is getting ready. Do the same warm-up every time so your brain has a job. Pick one plan for the race, like \"pass two people on lap 3\", and breathe out slowly on the line. Everyone next to you feels it too."],
  [/stitch|side cramp|cramp/, () => "For a side stitch, slow slightly, breathe out hard as the opposite foot lands, and press on the spot. To avoid them, leave 2 to 3 hours after a big meal. For leg cramps, ease off and stretch gently."],
  [/altitude|elevation|sea level|high up|mountain/, () => "Distance races are slower up high because there's less oxygen. If you live and race at about the same height, your paces here already include it. Going higher: start slower than usual, since going out too fast costs far more up there. Sprints aren't hurt, and can even be a touch quicker."],
  [/snow|\bice\b|icy|freez|winter|cold/, () => "Layers, gloves and a hat, and start into the wind. On ice, forget pace and go by effort, or use a treadmill at 1% incline. Move the hard day if the footing is bad. If it's dangerously cold, stay in."],
  [/heat|\bhot\b|summer/, () => "Run early, drink before you go, and slow down by 20 to 30 sec per mile when it's hot. Give yourself 10 to 14 days to get used to it. Dizzy, chilled or confused means stop, get in the shade and get help.\n\nSummer is where XC seasons are made: mostly easy miles, a weekly long run and strides."],
  [/smok|wildfire|air quality|\baqi\b/, () => "Check AirNow. Under 100 is fine for most people. From 101 to 150, go short and easy, and skip it if you have asthma. Over 150, run inside or take the day off."],
  [/thunder|lightning|storm/, () => "If you hear thunder, get inside. Wait 30 minutes after the last thunder before going back out."],
  [/shoe|spike/, () => "Trainers last about 300 to 500 miles. Two pairs you rotate is ideal. Get spikes for your event: distance spikes for 800 and up, sprint spikes for 400 and down. For XC, use longer pins in mud and shorter ones on hard ground. Wear new spikes in practice before racing in them."],
  [/hill/, () => "Hills are strength work without the gym. Do 6 to 8 × 45 sec, strong up, walk or jog down. Short steps, tall chest, drive the arms. In a race, keep the same effort up the hill, then push over the top when others relax."],
  [/stride/, () => "Strides are 4 to 6 fast, relaxed runs of about 20 sec. Build to around mile pace and walk back until you're fully recovered. They keep you quick without making you tired."],
  [/strength|lift|weights|gym|core|squat|plyo/, () => "Two short sessions a week, on hard days or after an easy run. Squats, lunges, step-ups, single-leg deadlifts, calf raises and planks. Learn the form with light weight first, and ease off the week of a big meet."],
  [/more miles|mileage|how (many|much).*(run|miles)|miles (a|per) week/, c => c.vdot ? `You started this plan at ${c.profile.miles} miles a week. Add about 5 to 10% a week, then take every fourth week easier. The plan does that for you. If something starts to hurt, hold the miles where they are.` : "Sprinters don't need weekly miles. Two or three quality sprint days and good strength work beat any amount of jogging."],
  [/taper|week (of|before)/, () => "Run less, keep a bit of speed, and add nothing new. Cut miles by about a third two weeks out and by half in race week. Feeling sluggish midweek is normal."],
  [/miss(ed)? (a |some )?(run|day|week|practice|workout)|time off|behind/, () => "Don't make it up. Missed one or two days: carry on as planned. Missed a week: do an easy week first. Missed two or more: restart at about half your miles and build back."],
  [/800|half mile/, c => `Go out quick but relaxed, with the first lap about 1 to 3 seconds faster than the second. The race is decided from 400 to 600, when it starts to hurt and everyone slows. Push there, then use your arms the last 100.${c.vdot ? ` You look good for around ${clock(predict(c.vdot, 800))}.` : ""}`],
  [/3200|two mile|2 mile/, c => `The first two laps should feel too easy. Lock into pace, sit on someone's shoulder, and focus on laps 5 and 6, where people drift. Start pushing with 600 to go.${c.vdot ? ` Even pace for you is about ${clock(predict(c.vdot, 3200) / 8)} a lap.` : ""}`],
  [/1600|\bmile\b/, c => `Even laps win. Lap 1 will feel easy, so hold back. Lap 3 is the one everyone loses: try to make it your fastest effort. Kick from 250 to 300 out.${c.vdot ? ` Even pace for you is about ${clock(predict(c.vdot, 1600) / 4)} a lap.` : ""}`],
  [/5 ?k|cross|\bxc\b|course/, c => `Get a decent position in the first 400, then settle before the first mile. Work the middle mile, because that's where places are won. Pass people right after hills and turns.${c.vdot ? ` Your flat 5K is around ${clock(predict(c.vdot, 5000))}, and hilly courses are slower.` : ""}`],
  [/400|quarter/, () => "Get out hard for 50 m, float the back straight tall and relaxed, start working at 200, and hold your form when it burns. The last 100 is about slowing down less than everyone else."],
  [/100|200|sprint|start|block/, () => "Push the ground back for the first 30 m, stay low, and come up gradually. Then run tall with loose hands and face. For the 200, run the curve hard and lean slightly in. Rest fully between sprints in training."],
  [/pack|bring|bag/, () => "Uniform, spikes and spare pins, trainers, sweats, extra socks, a water bottle, snacks, sunscreen, hat and gloves, and a trash bag to sit on. Spring meets can go through every season in one day."],
  [/pace/, c => c.paces ? `Easy: ${clock(c.paces.easy[0])} to ${clock(c.paces.easy[1])} per mile\nTempo: ${clock(c.paces.tempo)} per mile\nIntervals: ${clock(lap(c.paces.interval, 400))} per lap\nSpeed: ${clock(lap(c.paces.rep, 200))} per 200` : `Smooth 200s: ${clock(c.sprint[200] / 0.72)}\n150s: ${clock(150 / (200 / c.sprint[200] * 0.94), true)}`],
  [/faster|improve|\bpr\b|get better|motivat|lazy|quit/, () => "Boring answer: be consistent. Months of mostly easy running, two hard days a week, good sleep and enough food beat any magic workout. On days you don't feel like it, promise yourself 10 minutes. You'll nearly always keep going."],
  [/who are you|what are you|are you (real|an? ai)|your name/, () => "Reddach, the rat, in running mode. I'm not using AI here. I answer from written advice and your own numbers, so I won't invent things. If I don't know, I'll say so."],
  [/^(hi|hey|hello|yo|sup)\b/, () => "Hey. Ask me about your paces, today's run, race plans, soreness or food."],
  [/thank|thx|\bty\b/, () => "Any time. Now go to bed early."],
];
export function answer(text, c) {
  const q = text.toLowerCase().replace(/[’]/g, "'");
  const hit = BOOK.find(([re]) => re.test(q));
  return hit ? hit[1](c, q) : "I don't have a good answer to that one, and I'd rather not make one up. Ask your coach, or try me on paces, race plans, soreness, food, sleep, weather or gear.";
}
