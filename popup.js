document.addEventListener('DOMContentLoaded', function () {
  var input = document.getElementById('keyword');
  var saveBtn = document.getElementById('save');
  var msg = document.getElementById('msg');

  // 現在の設定を読み込む
  chrome.storage.sync.get({ keyword: '休' }, function (data) {
    input.value = data.keyword;
  });

  saveBtn.addEventListener('click', function () {
    var value = input.value.trim();
    if (!value) {
      msg.textContent = 'キーワードを入力してください';
      msg.style.color = '#d83b01';
      return;
    }
    chrome.storage.sync.set({ keyword: value }, function () {
      msg.textContent = '保存しました';
      msg.style.color = '#107c10';
      setTimeout(function () { msg.textContent = ''; }, 2000);
    });
  });
});
