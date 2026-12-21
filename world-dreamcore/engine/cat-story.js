// engine/cat-story.js : règle d'écriture = le chat ne parle que de ce qui vient d'arriver,
// de ce que tu as vraiment répondu, ou du nom qu'il attend.
export function createStory(h) {
  const { say, ask, mood, M, save, fresh, askName } = h;
  const R = {};                                     // tes réponses de CETTE partie
  const T = { close: 0, hide: 0, control: 0 };
  let touches = 0, step = 0;
  const line = async (text, m) => { mood(m || ''); await say(text); mood(''); };
  async function choose(id, question, opts) {
    const o = opts[await ask(question, opts.map(x => x[0]))];
    T[o[1]]++; R[id] = o[0]; step++;
    await line('You said:| “' + o[0] + '”', '');     // il répète, pour que sa réaction ait un sens
    await line(o[3], o[2]);
  }
  const chapters = [
    async () => {
      await say('Wait.| Let me explain before you walk.| This place is your dream.| I live in it.');
      if (!M.name) { await say('I am the cat you made up.| What is your name?', { keep: true }); M.name = await askName(); save(); }
      await line(M.name + '.| You once promised me a name,| and woke up before saying it.', 'sad');
      await say('If you open the last door| and I still have none,| I disappear.| So I will ask you things,| to find a name that comes from you.');
      await choose('help', 'Will you help me?', [
        ['Yes, I will help.', 'close', 'sweet', 'Thank you.| Walk with me.| I will ask on the way.'],
        ['I do not remember you.', 'hide', 'sad', 'That is all right.| You were half asleep.| Get to know me again.'],
        ['I am not sure I want to.', 'control', 'sad', 'That is fair.| Walk anyway.| Decide at the last door.']]);
    },
    async () => {
      await say('For your name idea, first question.| You made me on a night| when you did not want to be alone.');
      await choose('night', 'On nights like that now,| what do you do?', [
        ['I talk to someone.', 'close', 'sweet', 'Good.| Then my name can be a light one.| It does not have to carry everything.'],
        ['I stay in my head.', 'hide', 'sad', 'That is where you keep me.| It is cosy.| I would like you to have more than me.'],
        ['I keep myself busy.', 'control', '', 'So my name should be something| that lets you sit down.']]);
    },
    async () => {
      await say('Second question,| still for the name.');
      await choose('word', 'What would you like to hear| when you wake up?', [
        ['"I missed you."', 'close', 'sweet', 'Someone out there may be able to say that.| I only can in here.'],
        ['Nothing. Just quiet.', 'hide', '', 'Then a short name.| One that does not wake the house.'],
        ['"You were right."', 'control', 'sad', 'You have been arguing alone| for a while, I think.| Am I wrong?| You can tell me later.']]);
    },
    async () => {
      await say('Last one.| After this I will have enough.| Remember what you told me about hard nights:| “' + (R.night || '...') + '”');
      await choose('keep', 'When you wake,| what do you want to keep from me?', [
        ['Being kinder to myself.', 'close', 'sweet', 'Then I did my work.'],
        ['You. All of you.', 'hide', 'sad', 'I would like that.| But then you would keep sleeping.| Keep a piece.'],
        ['I do not know yet.', 'control', '', 'Good.| Not knowing means you are still looking.']]);
    }
  ];
  async function naming() {
    if (!M.name) M.name = 'Dreamer';
    await say('We are at the last door.| This is the name you promised.| What will you call me?', { keep: true });
    const names = ['Morning', 'Home', 'Stay'];
    M.catName = names[await ask('Choose my name.', names)]; save();
    await line(M.catName + '.| Now I will not disappear.| Go and wake up.', 'sweet');
  }
  // au toucher : il réagit au geste, rien d'inventé sur toi
  const touch = ['{wave:Prrr...}| That was behind the ear.| Correct.', 'You touched me.| I am still here.', 'Careful with the tie.', 'Again?| All right.| Once more.', 'That helps.| I was fading a little.', 'Your hand is warm,| for a dream.'];
  // dans le silence : d'où l'on en est
  const idle = () => !M.name ? ['I am by your side.| Come closer.| I have something to explain.']
    : step < 4 ? ['Take your time.| I still need your answers for my name.', 'We can stop a moment.| The last door will wait.', 'I am trying names in my head.| None fits yet.']
    : ['I have what I need.| Find the last door.', 'I will say nothing about where it is.| You can find it.'];
  return {
    T, chapters, naming,
    touch() { touches++; if (h.meow) h.meow(0.25); return line(fresh('s:touch', touch), ''); },
    idle() { return line(fresh('s:idle' + Math.min(step, 4), idle()), ''); },
    epilogue: () => (M.catName ? 'He is called ' + M.catName + ' now. He did not disappear. ' : '') + (touches ? 'You reached out to him ' + touches + ' times.' : 'You never touched him.')
  };
}
