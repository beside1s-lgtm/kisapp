import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, storage } from '@/lib/firebase';

/**
 * 결재·결석계 등의 첨부를 Storage `attachments/` 아래에 올리고 다운로드 주소를 돌려준다.
 * - 보안 규칙은 올린 사람(ownerUid) 표시가 있는 새 파일만 받고, 올린 본인만 주소를 발급받게 한다.
 * - 같은 순간에 올린 이름이 같은 파일끼리 덮어쓰지 않도록 임의 문자를 붙인다.
 * @param folder `attachments/` 다음 폴더 ('' = 바로 아래)
 */
export async function uploadAttachment(folder: string, fileName: string, data: Blob): Promise<string> {
  const unique = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const fileRef = ref(storage, ['attachments', folder, `${unique}_${fileName}`].filter(Boolean).join('/'));
  const ownerUid = auth.currentUser?.uid;
  await uploadBytes(fileRef, data, ownerUid ? { customMetadata: { ownerUid } } : undefined);
  return getDownloadURL(fileRef);
}
