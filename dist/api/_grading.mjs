// Server-only. Do not import this module into the offline edition or public reader.
// Score distinct claims once. A cited exhibit by itself cannot earn credit.
const evidence = [
  ['H02','H03','H05','T06','T07','T09','T10','M01','M02','M03','M04','M05','M06','M09'],
  ['P03','H03','H04','H05','T03','T04','T07','T09','T12','M02','M06','M08','M12'],
  ['C01','P02','T01','M07','M11','M12'],
  ['C01','P01','P02','P03','T01','T03','T08','M10','M11','M13'],
  ['C01','P01','P02','P03','H03','T01','T03','T04','T08','T09','M05','M06','M07','M08','M10','M11','M12','M13','M14']
];

function normalize(text) {
  return text.normalize('NFKC').toLowerCase()
    .replace(/[’']/g, '').replace(/[-‐‑–—]/g, ' ')
    .replace(/\b(?:didnt|wasnt|isnt|werent|doesnt|couldnt|wouldnt|cannot|cant)\b/g, 'not')
    .replace(/\b(?:mr|mrs|dr|ms)\./g, ' ')
    .replace(/\b10[.: ]?(07|17|26|31)\b/g, '10$1').replace(/\bten seventeen\b/g, '1017')
    .replace(/[:“”"]/g, ' ')
    .replace(/\b(?:harish(?: dutta?)?|dutta?|(?:sens |his |the )?secretary)s?\b/g, 'dutta')
    .replace(/\b(?:ananya(?: sen)?|(?:sens |his |the )?niece|heiress)s?\b/g, 'ananya')
    .replace(/\b(?:ishaan )?(?:mukherjee|mukhopadhyay|physician|doctor)s?\b/g, 'doctor')
    .replace(/\b(?:jamuna(?: devi)?|housekeeper|servant maid)s?\b/g, 'jamuna')
    .replace(/\b(?:farid )?rahmans?\b/g, 'rahman')
    .replace(/\b(dutta|ananya|doctor),\s*\1,?\s*/g, '$1 ')
    .replace(/\b(?:9th|ninth|number nine)\b/g, 'ninth')
    .replace(/\bnot (?:the )?(?:time of death|when he was killed)\b/g, 'false time')
    .replace(/\bnot (?:possibly )?(?:be true|hold up|hold|stand|work|fit|add up)\b/g, 'fails')
    .replace(/\b(?:not (?:the )?(?:real|actual|true|correct)|not when (?:sen|he) died)\b/g, 'false')
    .replace(/\bnot (?:the )?(?:guilty (?:one|party)|killer|murderer|culprit|guilty)\b/g, 'innocent')
    .replace(/\s+/g, ' ').trim();
}

// Keep negations from becoming positive matches. Never join separate claims
// across a sentence or a change of subject when assigning a suspect's role.
function affirmative(text) {
  return text.split(/[.!?;,]|\b(?:but|instead|however|rather than|whereas)\b/)
    .map(part => part.split(/\b(?:no|not|never|neither|nor|nobody|without|ruled out|except)\b/)[0].trim())
    .filter(Boolean);
}
const suspect = /\b(?:dutta|ananya|doctor|jamuna|rahman)\b/g;
const staging = /\b(?:stag\w*|post mortem|postmortem|after(?:ward|wards)?|later|already dead|once dead|fake\w*|plant\w*|theatrical|cover up|for show|deception|mislead\w*)\b/;
const fraud = /\b(?:embezzl\w*|divert\w*|misappropriat\w*|fraud\w*|steal\w*|stole\w*|theft|siphon\w*|skimm\w*|defraud\w*|redirect\w*|pilfer\w*|falsif\w*|forger\w*|peculation)\b/;
const inheritance = /\b(?:inherit\w*|disinherit\w*|heirs?|heiress|succession|(?:his|the|a|sens|new|changed|revised|last) will|estate|beneficiary|bequest)\b/;
const bait = /\b(?:bait|trap|frame\w*|false|falsely|decoy|mislead\w*|misdirection|red herring|smokescreen|scapegoat|apparent|plant\w*|ruse|diversion|distraction|staged|cover story|made to look|set up)\b/;
const doctorDiversion = /\b(?:doctor (?:(?:is|was|as|the|a|another|only|secondary|also|being|intended|to be) ){1,5}(?:suspect|distraction|decoy|framed|implicated|diversion|red herring)|(?:suspicion|suspect|implicate|frame|blame) (?:(?:was|is|fell|on|upon|toward|towards|to|the|at|dr) ){0,6}doctor)\b/;

function deductions(i, entry) {
  const finding = normalize(entry.answer);
  const text = normalize(entry.answer + '. ' + entry.reason);
  const claims = affirmative(text);
  const any = (...patterns) => claims.some(c => patterns.every(re => re.test(c)));
  const has = re => any(re);
  const only = (clause, name) => {
    const people = new Set(clause.match(suspect));
    return people.size === 1 && people.has(name);
  };
  const identified = name => affirmative(finding).some(c => only(c, name) &&
    /^(?:(?:it|answer|my answer|my suspect|the suspect|the one|this|that|i think it|i believe it) (?:is|was|must be|has to be) |its )?(?:dutta|ananya)$/.test(c));
  const asserts = (name, pattern) => claims.some(c => only(c, name) && pattern.test(c));
  const points = (value, match) => match ? value : 0;

  switch (i) {
    case 0: {
      const location = has(/\b(?:orchid (?:house|room|store\w*|greenhouse|shed)|orchidhouse|greenhouse|conservatory|orchidarium)\b/);
      const method = has(/\b(?:strang(?:l|ul)\w*|garrot\w*|asphyxia\w*|chok\w*|throttl\w*|ligature)\b/);
      const wound = any(/\b(?:throat|cut|slit|slash\w*|incision|knife|wound)\b/, staging);
      const clock = has(/\b1017\b/);
      const falseTime = any(/\b(?:clock|time|1017|pendulum)\b/,
        /\b(?:false|fak\w*|manipulat\w*|rigged|altered|decept\w*|staged|wrong|twisted|bent|tamper\w*|mislead\w*|deliberate\w*|fabricat\w*|set back|planted|lie|bogus|fixed)\b/);
      return points(4, location) + points(2, method) + points(2, method && has(/\b(?:wire|piano string|piano cord)\b/)) +
        points(4, wound) + points(2, clock) + points(2, falseTime);
    }
    case 1: {
      const broken = /\b(?:impossible|fails?|lied|lying|false|collaps\w*|untrue|contradict\w*|breaks|falls? apart|disprov\w*|inconsistent|fabricated|untenable|invalid)\b/;
      const cleared = /\bdutta (?:had |has |a |was |alibi |is |claim |an |perfectly )*(?:valid|solid|innocent|credible|true|holds|reliable|confirmed|airtight|sound|checks out)\b/.test(finding);
      const wrongAlibi = ['ananya','doctor','jamuna','rahman'].some(name => asserts(name, broken));
      const denied = /\bdutta (?:alibi |was |is |did |does )*not (?:false|impossible|lie|lying|fail|collapse|the one)\b/.test(finding);
      const alibi = asserts('dutta', /\b(?:alibi|claimed|claims|suspect|lied|story|account of|excuse)\b/);
      const named = !denied && !cleared && (asserts('dutta', broken) || ((identified('dutta') || alibi) && !wrongAlibi));
      if (!named) return 0;
      const work = has(/\b(?:copy\w*|copied|photocop\w*|correspondence|library|letters|1007|paper\w*|portfolio|left|leaving|desk|accounts?)\b/);
      const route = has(/\b(?:lift|dumb ?waiter|passage\w*|route|shaft|pulley|signet|fibres?|fibers?|cabinet|cupboard|service corridor|wax|black silk)\b/);
      return 10 + points(3, work) + points(3, route);
    }
    case 2: {
      const denied = /\bananya (?:is|was) (?:not|never) (?:the )?(?:ninth|listed|named)\b/.test(finding);
      const ninth = !denied && (asserts('ananya', /\b(?:ninth|innocent|name|entry|listed|heir|inherit\w*)\b/) || identified('ananya'));
      const leverage = has(/\b(?:bait|leverage|manipulat\w*|coerc\w*|pressure\w*|threat\w*|blackmail\w*|bargain\w*|compliance|control\w*|cooperat\w*|compel\w*|force\w*|trap|disinherit\w*|new will|cut (?:her )?off|frame\w*|scapegoat)\b/);
      return points(6, ninth) + points(5, has(inheritance)) + points(5, ninth && leverage);
    }
    case 3: {
      const diversion = any(inheritance, bait) || has(doctorDiversion) || any(/\b(?:poison\w*|cloves?|port|doctor presence)\b/, bait) ||
        /\b(?:not|never|no) (?:about |motivated by |for |the |ananya )*(?:inheritance|will|poison|revenge)\b/.test(text);
      const otherThief = ['ananya','doctor','jamuna','rahman'].some(name => asserts(name, fraud));
      const theft = has(fraud) && (!otherThief || asserts('dutta', fraud));
      const accounts = has(/\b(?:funds?|money|monies|monetary|financ\w*|land|estate|accounts?|charit\w*|relief|donations?|rent\w*|cash|proceeds)\b/);
      const proof = any(/\b(?:ledger|books?|register|records|documents|accounts)\b/,
        /\b(?:proof|prov\w*|evidence|show\w*|expos\w*|reveal\w*|detail\w*|list\w*|record\w*|document\w*|contain\w*|incriminat\w*|held|exposure|traced|demonstrat\w*)\b/) ||
        any(/\b(?:ledger|records?)\b/, fraud);
      return points(4, diversion) + points(4, theft) + points(2, theft && accounts) +
        points(3, proof && theft) + points(3, proof && theft && has(/\bdutta\b/));
    }
    case 4: {
      // Match a bare name only as the complete answer to a numbered part.
      const parts = finding.match(/^1[.)] (.*?) 2[.)] (.*?) 3[.)] \S/);
      const namedInPart = (index, name) => parts && parts[index].replace(/[.,;!]+$/, '') === name;
      const killer = namedInPart(1, 'dutta') ||
        has(/\bdutta (?:(?:was|is|the|actual|real|sole|who|himself|did) ){0,5}(?:killer|culprit|murderer|guilty|responsible|it)\b/) ||
        has(/\bdutta (?:(?:had|who|himself|has|secretly|actually|alone) ){0,3}(?:killed|kills|murdered|murders|strangled|strangles|garrotted)\b/) ||
        has(/\b(?:killer|culprit|murderer|killed by|murdered by|strangled by|guilty party) (?:(?:was|is|the|none other than) ){0,3}dutta\b/);
      const framed = namedInPart(2, 'ananya') ||
        has(/\bananya (?:was |is |would |should )?(?:(?:meant|supposed|intended|expected|set up) to )?(?:take|bear|shoulder|carry) the (?:blame|fall)\b/) ||
        has(/\b(?:fram\w*|implicat\w*|scapegoat|set up|blame\w*|pinned (?:it|the crime|the blame) on|suspicion (?:on|towards?|upon)) (?:(?:was|is|the|to be|innocent|on|at|poor) ){0,3}ananya\b/) ||
        has(/\bananya (?:(?:was|is|the|intended|primary|main|one|being|to be|had been|falsely|got) ){1,5}(?:framed|set up|scapegoat|implicated|blamed|patsy|fall guy|decoy)\b/);
      const delivery = /\b(?:courier\w*|lawyer\w*|legal|solicitor\w*|attorney\w*|entrust\w*|dispatch\w*|sent|send|safekeeping)\b/;
      const copies = has(/\b(?:duplicat\w*|backup|back up|second (?:ledger|copy)|spare ledger|replica|extra copy)\b/) ||
        any(/\b(?:copies|copy|copied|reproductions?|transcripts?)\b/, /\b(?:ledger|books?|proof|evidence|records?|accounts?|entries|pages)\b/);
      const protectedCopy = (copies && has(delivery)) ||
        any(/\b(?:ledger|book|original)\b/, /\b(?:bait|decoy|trap|ruse)\b/) ||
        (copies && any(/\b(?:evidence|proof|records?|truth)\b/, /\b(?:surviv\w*|safe|remain\w*|preserv\w*|intact)\b/));
      const diversion = has(doctorDiversion);
      return points(6, killer) + points(5, framed) + points(3, copies) + points(2, protectedCopy || diversion);
    }
  }
}

export function grade(entries) {
  const questions = entries.map((entry, index) => {
    const facts = deductions(index, entry);
    const relevant = entry.cites.filter(id => evidence[index].includes(id)).length;
    return facts + Math.min(facts, 2 * relevant);
  });
  return { total: questions.reduce((sum, value) => sum + value, 0), questions };
}
