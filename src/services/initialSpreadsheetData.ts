import training from './initialData/training.json';
import materi from './initialData/materi.json';
import contents from './initialData/contents.json';

const users = [
  {
    id: 'user-1',
    email: 'aldaputri@gmail.com',
    password: '123',
    namaLengkap: 'Alda Putri Pramesti',
    role: 'superadmin',
    roles: ['superadmin'],
    golongan: 'Penuntun',
    pendidikan: 'S1',
    pelatihan: ['Jati 1', 'Jati 2', 'Jari 1', 'Jari 2', 'Jawi'],
    asalKwarda: 'Kwartir Wilayah Jawa Tengah',
    qabilah: 'Universitas Muhammadiyah Semarang',
    alamat: 'Jl. Kedungmundu Raya No. 18, Semarang',
    isVerified: true,
    sosmed: '@aldaputri',
    noHp: '081234567890'
  },
  {
    id: 'user-2',
    email: 'admin@hwjateng.com',
    password: '123',
    namaLengkap: 'Administrator Wilayah',
    role: 'superadmin',
    roles: ['superadmin', 'admin', 'kwarda', 'sugli'],
    golongan: 'Penuntun',
    pendidikan: 'S1',
    pelatihan: ['Jati 1', 'Jati 2', 'Jari 1', 'Jari 2', 'Jawi'],
    asalKwarda: 'Kwartir Wilayah Jawa Tengah',
    qabilah: 'Kwarwil HW Jateng',
    alamat: 'Semarang, Jawa Tengah',
    isVerified: true,
    sosmed: '@hwjateng',
    noHp: '081234567891'
  },
  {
    id: 'user-3',
    email: 'materihw@gmail.com',
    password: '123',
    namaLengkap: 'Tim Materi HW',
    role: 'admin',
    roles: ['admin'],
    adminType: 'materi',
    golongan: 'Pembina',
    pendidikan: 'S1',
    pelatihan: ['Jati 1'],
    asalKwarda: 'Kwartir Wilayah Jawa Tengah',
    qabilah: 'Kwarwil HW Jateng',
    alamat: 'Semarang, Jawa Tengah',
    isVerified: true,
    sosmed: '@materihw',
    noHp: '081234567892'
  },
  {
    id: 'user-4',
    email: 'medkom@hwjateng.com',
    password: '123',
    namaLengkap: 'Tim Medkom HW Jateng',
    role: 'admin',
    roles: ['admin'],
    adminType: 'medkom',
    golongan: 'Penuntun',
    pendidikan: 'S1',
    pelatihan: ['Jati 1'],
    asalKwarda: 'Kwartir Wilayah Jawa Tengah',
    qabilah: 'Kwarwil HW Jateng',
    alamat: 'Semarang, Jawa Tengah',
    isVerified: true,
    sosmed: '@medkomhwjateng',
    noHp: '081234567893'
  },
  {
    id: 'user-5',
    email: 'fatihasaleem@gmail.com',
    password: '123',
    namaLengkap: 'Fatiha Saleem',
    role: 'sugli',
    roles: ['sugli', 'umum'],
    golongan: 'Penghela',
    pendidikan: 'SMA/SMK/MA',
    pelatihan: ['Jawi'],
    asalKwarda: 'Kota Semarang',
    qabilah: 'Qabilah SMA Muhammadiyah 1 Semarang',
    alamat: 'Semarang, Jawa Tengah',
    isVerified: true,
    sosmed: '@fatihasaleem',
    noHp: '081234567894'
  }
];

export const INITIAL_SPREADSHEET_DATA = {
  users,
  materi,
  contents,
  training
};
