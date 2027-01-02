"""Run the adjacent 250 ms replay with the manifest and book for this study."""
from pathlib import Path
from importlib.util import spec_from_file_location,module_from_spec
import sys
HERE=Path(__file__).resolve().parent
previous=HERE.parent/'invasion'
sys.path.insert(0,str(previous))
spec=spec_from_file_location('invasion_replay',previous/'replay.py')
driver=module_from_spec(spec)
spec.loader.exec_module(driver)
driver.HERE=HERE
driver.replay(sys.argv[1])
