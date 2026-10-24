import sys
import unittest
from pathlib import Path
from unittest.mock import patch
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'python'))
import demo


class Safety(unittest.TestCase):
    def test_dry_never_uses_network(self):
        with patch.object(demo, 'request', side_effect=AssertionError('network')):
            self.assertEqual(demo.run('test')['mode'], 'dry')

    def test_changed_card_stops_before_task(self):
        with patch.object(demo, 'request', return_value={'name': 'Real Shop'}) as req:
            with self.assertRaises(ValueError): demo.run('test', True)
            self.assertEqual(req.call_count, 1)

    def test_error_and_noncompletion_are_not_success(self):
        for r in [{'error': {'code': -1}}, {'result': {'task': {'status': {'state': 'TASK_STATE_INPUT_REQUIRED'}}}}]:
            with self.assertRaises(ValueError): demo.summarize(r, 'test', 'book', True)

    def test_missing_callback_is_not_success(self):
        r={'result':{'task':{'id':'test','status':{'state':'TASK_STATE_COMPLETED'},'artifacts':[{'parts':[{'data':{}}]}]}}}
        with self.assertRaises(ValueError): demo.summarize(r, 'test', 'check_availability', True)

    def test_no_booking_is_not_success(self):
        r={'result':{'task':{'id':'test','status':{'state':'TASK_STATE_COMPLETED'},'artifacts':[{'parts':[{'data':{'callback_check':'unverified','booked':False}}]}]}}}
        with self.assertRaises(ValueError): demo.summarize(r, 'test', 'book_first_available', True)

    def test_private_capabilities_removed(self):
        r={'result':{'task':{'id':'test','status':{'state':'TASK_STATE_COMPLETED'},'artifacts':[{'parts':[{'data':{'callback_check':'unverified','slots':[{'slot':'SECRET'}],'status_url':'SECRET'}}]}]}}}
        self.assertNotIn('SECRET', str(demo.summarize(r,'test','check_availability',True)))

    def test_booking_uses_five_future_local_days_no_message_fallback(self):
        d=demo.data_for('book_first_available')
        self.assertEqual(len(d['options']),5)
        self.assertEqual(d['fallback'],'none')
        self.assertGreater(d['options'][0]['date'],str(demo.datetime.now(demo.ZoneInfo('America/New_York')).date()))


if __name__ == '__main__': unittest.main()
