// engine/cat-story.js : un chat créé par ton imagination, le seul qui peut t'aider à sortir du rêve.
// Il ne répète jamais ta réponse.
export function createStory(h) {
  const { say, ask, mood, fresh, M, save, askName } = h;
  const T = { close: 0, hide: 0, control: 0 };
  let touches = 0, step = 0;
  const any = a => a[Math.floor(Math.random() * a.length)];
  const line = async (text, m) => { mood(m || ''); await say(text); mood(''); };
  const tell = async (...groups) => { for (const g of groups) await say(any(g)); };
  async function choose(questions, opts) {
    const o = opts[await ask(any(questions), opts.map(x => x[0]))];
    T[o[1]]++; step++;
    await line(any(o[2]), o[1] === 'close' ? 'sweet' : '');
  }
  const chapters = [
    async () => {
      await tell(
        ['You are dreaming.| Your body is asleep,| and your mind built this place.', 'This is a dream.| You fell asleep,| and your mind made these rooms.'],
        ['I am a cat| your imagination created.', 'Your imagination made me,| a small cat who stays awake.'],
        ['I am the only one| who can help you {gold:get out}.', 'Only I know| how to lead you {gold:out}.']);
      if (!M.name && askName) {
        await say('What should I call you?', { keep: true });
        M.name = await askName(); save();
        await say('Good,| ' + M.name + '.| Now I will not lose you.');
      }
      await choose(['Will you follow me?', 'Shall we look for the way out?'], [
        ['Yes.', 'close', ['Good.| We go slowly.', 'Thank you.| Stay where I can see you.']],
        ['I can manage alone.', 'control', ['You may try.| But the doors only open with me.', 'Very well.| I will stay near, just in case.']],
        ['I am a little scared.', 'hide', ['That is all right.| We will go one room at a time.', 'Then stay close.| Nothing has to happen fast.']]]);
    },
    async () => {
      await tell(['Dreams feel calm.| That is why it is hard to leave them.', 'It is quiet here.| Quiet can make you forget to wake up.']);
      await choose(['What is waiting for you| when you wake?', 'Why would you want to wake up?'], [
        ['People who care about me.', 'close', ['That is a good reason| to keep walking.', 'Then keep their faces in mind.']],
        ['I am not sure.', 'hide', ['You can find out later.| First, wake up.', 'Not knowing is fine.| Morning gives you time.']],
        ['Too many things to do.', 'control', ['Choose only one for the morning.', 'They can wait in line.| One at a time.']]]);
    },
    async () => {
      await tell(['The longer you stay,| the more this place feels like home.| {blue:That is the danger.}', 'Be careful.| After a while,| a dream starts to feel true.']);
      await choose(['If you forget you are dreaming,| what should I do?', 'And if you want to stay here?'], [
        ['Call me until I hear you.', 'close', ['I can do that.| I am very loud for my size.', 'I will.| Listen for me.']],
        ['Let me rest a little.', 'hide', ['A little.| Then I will pull your sleeve.', 'Rest.| I will keep count of the time.']],
        ['I will not forget.', 'control', ['I hope so.| I will watch anyway.', 'Good.| Say it again at the next door.']]]);
    },
    async () => {
      await tell(['Morning is close.| The colours are getting thin.', 'I can feel it.| You are almost awake.']);
      await choose(['What will you keep from this dream?', 'When you wake,| what do you want to remember?'], [
        ['Being kinder to myself.', 'close', ['Then this walk was worth it.', 'Keep that one carefully.']],
        ['You.', 'hide', ['Keep the memory of me.| Not the sleep.', 'You made me once.| You can think of me awake.']],
        ['I do not know yet.', 'control', ['Some things make sense| only at breakfast.', 'It will come.| No hurry.']]]);
    }
  ];
  async function lastDoor() {
    await say(any(['This is the last door.| I can open it now.', 'Here is the way out.| I will open it for you.']), { keep: true });
    const c = await ask('Are you ready?', ['Yes. Wake me up.', 'Not yet.']);
    await line(c ? 'I will count with you.| Three.| Two.| One.| {gold:Open your eyes.}' : 'Thank you for trusting me.| {gold:Open your eyes.}', 'sweet');
  }
  const touch = ['{wave:Prrr...}| That was behind the ear.| Correct.', 'You touched me.| I am still here.', 'Careful with the tie.', 'Again?| All right.| Once more.', 'Your hand is warm,| for a dream.', '{wave:Mrrp.}', 'You may scratch.| You may not squeeze.', 'If I purr,| pretend you did not hear.', 'That feels real.| Good sign.', 'You imagined me very soft.'];
  const idle = [
    ['Look at me for a moment.| I have something to explain.', 'Do not wander far.| This dream changes quickly.', 'I will sit here until you are ready.', 'You are safe.| You are only asleep.', 'Take a look around.| Then we go.'],
    ['Take your time.| I will not leave without you.', 'Still with me?| Good.', 'If something looks familiar,| do not stay too long.', 'I like it when you stop.| My legs are short.', 'Somewhere,| your real pillow is waiting.', 'Do you remember falling asleep?| Few people do.', 'This place came from your head.| You have odd taste.| I like it.', 'Breathe.| Then take one more step.'],
    ['Keep your eyes open.| Doors like to hide.', 'The dream is getting thinner.', 'I wonder what you will do first| when you wake.', 'You have come a long way.', 'I am still with you.']
  ];
  return {
    T, chapters, lastDoor,
    touch() { touches++; if (h.meow) h.meow(0.25); return line(fresh('s2:touch', touch), ''); },
    idle() { const i = step === 0 ? 0 : (step < 4 ? 1 : 2); return line(fresh('s2:idle' + i, idle[i]), ''); },
    epilogue: () => touches ? 'You reached out to him ' + touches + ' times.' : 'You never touched him.'
  };
}
