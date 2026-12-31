"""Read only the current Fastchess run's structured event stream."""
import json
from pathlib import Path
import sys

NAMES = ['gma-engine-candidate', 'gma-engine-prod']


def verify(stream):
    started = ended = False
    pending = {}
    games = 0
    for line in stream:
        item = json.loads(line)
        name = item['event']
        if ended:
            raise ValueError('Events after tournament finish')
        if not started:
            if (name != 'tournament_started' or item['schema'] != 1 or item['engines'] != NAMES
                    or item['sprt'] is not True or item['resumed'] is not False):
                raise ValueError('Wrong SPRT setup, engine order or event schema')
            started = True
        elif name == 'game_started':
            if (item['game'] in pending or {item['white'],item['black']} != set(NAMES)
                    or len(item['opening']) != 16):
                raise ValueError('Bad match opening or engine')
            pending[item['game']] = item['white']
        elif name == 'game_finished':
            pending.pop(item['game'])
            if item['result'] not in ('1-0','0-1','1/2-1/2'):
                raise ValueError('Unscored result')
            if item['termination'] not in ('normal','adjudication'):
                raise ValueError('Engine fault during match')
            games += 1
        elif name == 'game_aborted':
            # Fastchess stops outstanding games after a decision.
            pending.pop(item['game'])
        elif name == 'tournament_finished':
            if item['reason'] != 'sprt_h1' or item['resumable'] is not False:
                raise ValueError('No conclusive H1: '+str(item.get('reason')))
            ended = True
        elif name not in ('move','thinking'):
            raise ValueError('Unknown event')
    if not ended or games < 2:
        raise ValueError('Truncated or empty match')
    return games


if __name__ == '__main__':
    with Path(sys.argv[1]).open() as stream:
        print('SPRT accepted H1 after',verify(stream),'games')
