import importlib.util
import unittest
from unittest.mock import patch
from pathlib import Path

path=Path(__file__).resolve().parents[1]/'skills/odile-m2m/scripts/direct.py'
spec=importlib.util.spec_from_file_location('direct',path)
direct=importlib.util.module_from_spec(spec)
spec.loader.exec_module(direct)


class Boundary(unittest.TestCase):
    def test_invalid_key_header_rejected_without_transport_or_value(self):
        for value in ['SYNTHETIC\nVALUE', 'SYNTHETIC\rVALUE', 'SYNTHETIC☃VALUE']:
            with self.subTest(value=value), patch.dict(direct.os.environ, {'SYNTHETIC_KEY': value}), \
                    patch.object(direct.urllib.request, 'build_opener', side_effect=AssertionError('transport called')):
                with self.assertRaisesRegex(ValueError, '^Named key variable contains invalid header characters$'):
                    direct.request(direct.API+'/b/demo-club', key_env='SYNTHETIC_KEY')

    def test_business_path_cannot_escape(self):
        for biz in ['../ops','https://bad.test','x?key=secret','']:
            with self.assertRaises(ValueError): direct.endpoint(biz)
        self.assertTrue(direct.endpoint('demo-club').endswith('/b/demo-club'))

    def test_only_advertised_skills(self):
        with self.assertRaises(ValueError): direct.validate({'skill':'book'},['take_message'])

    def test_callback_and_length(self):
        data={'skill':'take_message','caller_name':'Demo','need':'Demo','callback_number':'123'}
        with self.assertRaises(ValueError): direct.validate(data,['take_message'])
        data.update(callback_number='+12025550123',need='x'*501)
        with self.assertRaises(ValueError): direct.validate(data,['take_message'])

    def test_booking_requires_signed_slot(self):
        data={'skill':'book','caller_name':'Demo','need':'Demo','callback_number':'+12025550123'}
        with self.assertRaises(ValueError): direct.validate(data,['book'])


if __name__=='__main__': unittest.main()
