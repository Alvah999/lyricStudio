from lyrics import check, ask

MOODS = ('dusk','frost','ember')
FOCI = ('river','bridge','cafe')


def storyboard(song, clock, model=None):
    lines = [song['lines'][cue['index']]['zh'].replace('|','') for cue in clock['cues']]
    if model:
        choices = model('story',lines)
    else:
        choices = []
        for text in lines:
            mood = 'frost' if any(w in text for w in ('雪','冷','冰','孤独')) else (
                   'ember' if any(w in text for w in ('火','阳光','温暖')) else 'dusk')
            focus = 'river' if any(w in text for w in ('水','河','海','漩涡')) else (
                    'bridge' if any(w in text for w in ('远','回去','桥','离开')) else 'cafe')
            choices.append(dict(mood=mood,focus=focus))
    check(isinstance(choices,list) and len(choices)==len(lines),'Wrong shot count')
    result=[]
    for cue,choice in zip(clock['cues'],choices):
        check(isinstance(choice,dict) and choice.get('mood') in MOODS and choice.get('focus') in FOCI,
              'Unknown camera or palette')
        result.append(dict(index=cue['index'],first=cue['first'],mood=choice['mood'],focus=choice['focus']))
    return result
