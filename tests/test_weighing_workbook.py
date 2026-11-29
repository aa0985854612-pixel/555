"""Read Excel weights without creating any farm records."""
import base64,io,unittest
from datetime import datetime
from openpyxl import Workbook
from app.domain import Invalid
from app.weighing_workbook import preview_weighing_workbook

class WeighingWorkbookTests(unittest.TestCase):
 def workbook(self):
  book=Workbook();sheet=book.active;sheet.title='5(22)';sheet['A2']='豬隻秤重表';sheet['C4']='JD-115-33';sheet['K4']='5棟';sheet['G3']=datetime(2026,11,14);sheet['A8']='豬隻周齡:16週';sheet['C8']='頭部';sheet['D8']='2A';sheet['E8']=86;sheet['F8']=81;sheet['C9']='中部';sheet['D9']='2B';sheet['E9']=91;sheet['F9']=79;sheet['C13']='尾部';sheet['D13']='8B';sheet['E13']=95
  return book,sheet
 def encode(self,book):
  out=io.BytesIO();book.save(out);return base64.b64encode(out.getvalue()).decode()
 def test_conflict_and_single_date_are_explicit_and_weights_preserved(self):
  book,_=self.workbook();encoded=self.encode(book);result=preview_weighing_workbook(encoded);s=result['sessions'][0]
  self.assertEqual((s['barn'],s['batch'],s['date'],s['age_days']),('5棟','JD-115-33','2026-11-14',154));self.assertEqual(s['age_options'],[16,22]);self.assertTrue(s['date_from_other_column'])
  self.assertEqual(s['pens'],[{'pen':'2A','section':'head','individual_kg':[86,81]},{'pen':'2B','section':'middle','individual_kg':[91,79]},{'pen':'8B','section':'tail','individual_kg':[95]}]);self.assertEqual(s['session_id'],preview_weighing_workbook(encoded)['sessions'][0]['session_id'])
 def test_invalid_weights_or_missing_date_do_not_produce_sessions(self):
  book,sheet=self.workbook();sheet['E8']=0
  with self.assertRaises(Invalid):preview_weighing_workbook(self.encode(book))
  book,sheet=self.workbook();sheet['G3']=None
  with self.assertRaises(Invalid):preview_weighing_workbook(self.encode(book))
 def test_unsupported_file_rejected(self):
  with self.assertRaises(Invalid):preview_weighing_workbook(base64.b64encode(b'bad').decode())
if __name__=='__main__':unittest.main()
