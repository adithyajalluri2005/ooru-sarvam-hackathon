export const scenes = {
  auto: {
    name: 'Auto ride', role: 'Auto driver',
    goal: 'Get to Chennai Central for ₹180 or less.',
    steps: ['Name Chennai Central', 'Negotiate within ₹180', 'Agree on the fare'],
    lines: [
      ['எங்க போணும்?', 'Enga ponum?', 'Where do you need to go?', 'Central poganum'],
      ['இருநூத்தி இருபது ரூபா ஆகும்.', 'Irunootthi irubadhu rooba aagum.', 'That’ll be ₹220.', 'Konjam kurainga'],
      ['நூத்தி எண்பது சரியா?', 'Nootthi enbadhu sariya?', 'Does ₹180 work?', 'Seri, polaam'],
      ['சரி, போலாம்!', 'Seri, polaam!', 'Deal. Let’s go!']
    ]
  },
  tea: {
    name: 'Tea shop', role: 'Tea seller',
    goal: 'Order two teas, one without sugar.',
    steps: ['Order two teas', 'Specify one without sugar', 'Confirm the order'],
    lines: [
      ['என்ன வேணும்?', 'Enna venum?', 'What would you like?', 'Rendu tea venum'],
      ['ரெண்டுக்கும் சர்க்கரை போடவா?', 'Rendukkum sakkarai podava?', 'Sugar in both?', 'Onnu sakkarai illama'],
      ['ரெண்டு டீ, ஒண்ணு சர்க்கரை இல்லாம, சரியா?', 'Rendu tea, onnu sakkarai illama, sariya?', 'Two teas, one without sugar, right?', 'Aama, sari'],
      ['இதோ உங்க டீ!', 'Idho unga tea!', 'Here are your teas!']
    ]
  },
  rent: {
    name: 'Rental enquiry', role: 'Landlord',
    goal: 'Find out rent, deposit and upkeep, then confirm all three.',
    steps: ['Ask about rent and deposit', 'Check maintenance', 'Confirm all three terms'],
    lines: [
      ['வீடு பத்தி என்ன தெரிஞ்சுக்கணும்?', 'Veedu pathi enna therinjukkanum?', 'What would you like to know?', 'Vaadagai, advance evlo?'],
      ['வாடகை ₹12000, அட்வான்ஸ் ₹60000.', 'Vaadagai ₹12000, advance ₹60000.', 'Rent ₹12,000, deposit ₹60,000.', 'Maintenance evlo?'],
      ['மாசம் ₹1000 மெயின்டனன்ஸ். எல்லாம் சரியா?', 'Maasam ₹1000 maintenance. Ellaam sariya?', 'Monthly maintenance is ₹1,000. All clear?', 'Vaadagai 12000, advance 60000, maintenance 1000, sari'],
      ['சரி, நன்றி!', 'Sari, nandri!', 'Great, thank you!']
    ]
  }
}

export function start(scene, mode) {
  return {scene, mode, step:0, patience:70, misses:0, attempted:false, aided:false, status:'playing'}
}

export function understand(raw) {
  const text = raw.toLowerCase().replace(/(\d),(?=\d)/g,'$1').trim()
  const numbers = [...text.matchAll(/\d+/g)].map(m=>Number(m[0]))
  return {
    numbers,
    fallback: /^(please |can you |could you |i |we |take me|reduce |how much|two teas|yes please|मुझे|कृपया|कितना)/.test(text) && !/[\u0b80-\u0bff]|anna|venum|ponga|poganum|kura/i.test(text),
    central: /central|சென்ட்ரல்/.test(text),
    reduce: /kurai|kora|kuraing|kammi|குறை|கொறை|கம்மி|lower|reduce/.test(text),
    confirm: /^(yes|ok|சரி|ஆமா|சரிங்க|seri|sari|aama|polaam)|\b(seri|sari|polaam|aama)\b|சரி|போலாம்/.test(text) && !/illai|இல்லை|வேணாம்|wrong/.test(text),
    two: /rendu|irandu|ரெண்டு|இரண்டு|two|\b2\b/.test(text) && /tea|டீ|தேநீர்/.test(text),
    unsweet: /one|onnu|ondru|ஒண்ணு|ஒன்று|ஒரு|\b1\b/.test(text) && /without sugar|sugar free|(sakkarai|sugar|சர்க்கரை) (illa|வேணா|இல்ல)/.test(text),
    sweet: /both sweet|both with sugar|ரெண்டுக்கும் சர்க்கரை|rendukkum sakkarai/.test(text),
    terms: /rent|va[ad]|வாடகை|advance|deposit|அட்வான்ஸ்/.test(text),
    fee: /maintenance|மெயின்டனன்ஸ்|பராமரிப்பு/.test(text),
    local: /ங்க|anna|konjam|கொஞ்சம்|rendu|ரெண்டு/.test(text),
    clarify: /repeat|again|மறுபடி|puriyala|புரியல/.test(text)
  }
}

export function play(previous, facts) {
  const s = {...previous}
  const {numbers,confirm,reduce} = facts
  let reason = 'Try the current goal again.'
  const before = s.step
  let uncertain = facts.clarify
  if (!uncertain && s.scene === 'auto') {
    if (facts.central) s.step = Math.max(1,s.step)
    if (numbers.length > 1 || (numbers.length && numbers[0] !== 180)) {
      uncertain = true
      reason = 'Check the fare against your ₹180 budget.'
    } else if (s.step && (reduce || numbers[0] === 180)) {
      s.step = 2
    }
    if (before === 2 && confirm && !uncertain) s.step = 3
  } else if (!uncertain && s.scene === 'tea') {
    if (facts.sweet || numbers.some(n=>![1,2].includes(n))) {
      reason = 'Only one tea should have sugar.'
      s.step = Math.min(1,s.step)
    } else {
      if (facts.two) s.step = Math.max(1,s.step)
      if (s.step && facts.unsweet) s.step = 2
      if (before === 2 && confirm) s.step = 3
    }
  } else if (!uncertain) {
    if (numbers.length && numbers.join() !== '12000,60000,1000') {
      uncertain = true
      reason = 'Check the amounts in rent, deposit, maintenance order.'
    } else {
      if (facts.terms) s.step = Math.max(1,s.step)
      if (s.step && facts.fee) s.step = 2
      if (before === 2 && confirm && numbers.length === 3) s.step = 3
      else if (before === 2 && confirm) reason = 'Repeat all three amounts to confirm.'
    }
  }
  if (uncertain) return {...previous,delta:0,reason:facts.clarify?'Listen again and retry.':reason}
  let delta = 0
  if (facts.fallback) {
    delta = -40
    reason = 'Full language switch. Try the next turn in Tamil.'
    if (s.scene === 'auto' && before === 1) s.review = 'reduction'
  } else if (s.step > before) {
    delta = facts.local ? 15 : 10
    reason = facts.local ? 'Goal met with a local expression.' : 'Goal met.'
  } else if (s.misses) {
    delta = -15
    reason = 'Two missed turns. Check the goal.'
  }
  s.misses = delta ? 0 : 1
  if (s.mode === 'practice') delta = 0
  s.patience = Math.max(0,Math.min(100,s.patience+delta))
  s.delta = s.patience - previous.patience
  s.reason = reason
  s.status = !s.patience ? 'switched' : s.step === 3 ? 'won' : 'playing'
  s.attempted = true
  return s
}
