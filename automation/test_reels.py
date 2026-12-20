import unittest, tempfile
from pathlib import Path
from unittest.mock import patch
import reels

class ReelsTests(unittest.TestCase):
    def item(self):
        return {"id":"demo","title":"Song","artist":"Artist","audio_url":"https://example.com/audio.mp3","rights_note":"Authorized by owner","rights_confirmed":True}
    def test_rights_required(self):
        x=self.item(); x["rights_confirmed"]=False
        with self.assertRaises(ValueError): reels.validate_queue([x])
    def test_unique_and_https(self):
        x=self.item(); self.assertEqual(reels.validate_queue([x]),[x])
        with self.assertRaises(ValueError): reels.validate_queue([x,x])
        x["audio_url"]="http://example.com/audio"
        with self.assertRaises(ValueError): reels.validate_queue([x])
    def test_timestamp_offset_and_repeated(self):
        lines=reels.parse_lrc("[offset:100]\n[00:01.00][00:05.00]你好\n[00:08.00]世界",20)
        self.assertEqual(len(lines),3); self.assertAlmostEqual(lines[0]["start"],1.1)
        self.assertAlmostEqual(lines[0]["end"],5.1)
    def test_excerpt(self):
        out=reels.excerpt([{"start":10,"end":30,"text":"你好"}],45,{"clip_length":20})
        self.assertEqual(out[0:2],(10,20)); self.assertEqual(out[2][0]["start"],0)
    def test_bad_color_id_rejected(self):
        l={"zh":"你|好","py":"nǐ|hǎo","mn":[[2,"Сайн"]],"start":0,"end":2}
        with self.assertRaises(ValueError): reels.validate_project([l],10)
    def test_already_posted_and_pending(self):
        x=self.item(); k=reels.track_key(x)
        state={"days":{"2026-12-20":{"track":k,"status":"published"}}}
        self.assertIsNone(reels.choose([x],state,"2026-12-20"))
        self.assertIsNone(reels.choose([x],state,"2026-12-21"))
        state["days"]["2026-12-20"]["status"]="pending"
        with self.assertRaises(RuntimeError): reels.choose([x],state,"2026-12-21")
    @patch.dict("os.environ",{"META_ACCESS_TOKEN":"fake","META_IG_USER_ID":"123","META_EXPECTED_USERNAME":"studio","META_API_MODE":"facebook"})
    @patch("reels.api")
    def test_meta_verify_wrong_account(self,api):
        api.return_value={"id":"123","username":"different"}
        with self.assertRaises(RuntimeError): reels.Meta().verify()
    @patch.dict("os.environ",{"META_ACCESS_TOKEN":"fake","META_IG_USER_ID":"123","META_EXPECTED_USERNAME":"studio","META_API_MODE":"facebook"})
    @patch("reels.api")
    def test_meta_upload_rejects_untrusted_uri(self,api):
        api.return_value={"id":"456","uri":"https://example.com/file"}
        with self.assertRaises(RuntimeError): reels.Meta().upload(Path("not-needed"),"caption")
        self.assertEqual(api.call_count,1)
    @patch.dict("os.environ",{"META_ACCESS_TOKEN":"fake","META_IG_USER_ID":"123","META_EXPECTED_USERNAME":"studio","META_API_MODE":"facebook"})
    @patch("reels.api")
    def test_meta_mock_full_flow(self,api):
        api.side_effect=[{"id":"123","username":"studio"},{"id":"456","uri":"https://rupload.facebook.com/ig-api-upload/v23.0/456"},{"success":True},{"status_code":"FINISHED"},{"id":"789"}]
        with tempfile.TemporaryDirectory() as t:
            p=Path(t)/"video.mp4"; p.write_bytes(b"test")
            m=reels.Meta(); self.assertEqual(m.verify(),"studio")
            self.assertEqual(m.publish(m.upload(p,"caption")),"789")
        self.assertEqual(api.call_count,5)

if __name__=="__main__": unittest.main()
