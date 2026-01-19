import { supabase } from '../config/supabase.js';

export const enrollInTraining = async (req, res) => {
  try {
    const { trainingId } = req.body;
    const employeeId = req.user.id;

    // Check if training exists
    const { data: training, error: trainingError } = await supabase
      .from('trainings')
      .select('*')
      .eq('id', trainingId)
      .single();

    if (trainingError || !training) {
      return res.status(404).json({ message: 'Training not found' });
    }

    // Check if already enrolled
    const { data: existingEnrollment } = await supabase
      .from('enrollments')
      .select('*')
      .eq('employee_id', employeeId)
      .eq('training_id', trainingId)
      .single();

    if (existingEnrollment && existingEnrollment.status === 'ENROLLED') {
      return res.status(400).json({ message: 'Already enrolled in this training' });
    }

    // CRITICAL: Check seat availability
    const { count } = await supabase
      .from('enrollments')
      .select('*', { count: 'exact', head: true })
      .eq('training_id', trainingId)
      .eq('status', 'ENROLLED');

    if (count >= training.seat_limit) {
      return res.status(400).json({ 
        message: 'Training is full. No seats available.',
        availableSeats: 0,
        seatLimit: training.seat_limit
      });
    }

    // Create or update enrollment
    let enrollment;
    if (existingEnrollment) {
      const { data, error } = await supabase
        .from('enrollments')
        .update({ 
          status: 'ENROLLED',
          enrolled_at: new Date().toISOString()
        })
        .eq('id', existingEnrollment.id)
        .select(`
          *,
          training:trainings!enrollments_training_id_fkey(
            *,
            trainer:users!trainings_trainer_id_fkey(id, name, email)
          )
        `)
        .single();

      if (error) throw error;
      enrollment = data;
    } else {
      const { data, error } = await supabase
        .from('enrollments')
        .insert([
          {
            employee_id: employeeId,
            training_id: trainingId,
            status: 'ENROLLED'
          }
        ])
        .select(`
          *,
          training:trainings!enrollments_training_id_fkey(
            *,
            trainer:users!trainings_trainer_id_fkey(id, name, email)
          )
        `)
        .single();

      if (error) throw error;
      enrollment = data;
    }

    res.status(201).json({
      message: 'Enrolled successfully',
      enrollment
    });
  } catch (error) {
    console.error('Enrollment error:', error);
    res.status(500).json({ message: 'Server error during enrollment' });
  }
};

export const getMyEnrollments = async (req, res) => {
  try {
    const employeeId = req.user.id;

    const { data: enrollments, error } = await supabase
      .from('enrollments')
      .select(`
        *,
        training:trainings!enrollments_training_id_fkey(
          *,
          trainer:users!trainings_trainer_id_fkey(id, name, email)
        )
      `)
      .eq('employee_id', employeeId)
      .eq('status', 'ENROLLED')
      .order('enrolled_at', { ascending: false });

    if (error) throw error;

    // Add stats to each enrollment
    const enrollmentsWithStats = await Promise.all(
      enrollments.map(async (enrollment) => {
        const { count } = await supabase
          .from('enrollments')
          .select('*', { count: 'exact', head: true })
          .eq('training_id', enrollment.training.id)
          .eq('status', 'ENROLLED');

        return {
          ...enrollment,
          training: {
            ...enrollment.training,
            enrolledCount: count || 0,
            availableSeats: enrollment.training.seat_limit - (count || 0)
          }
        };
      })
    );

    res.json({ enrollments: enrollmentsWithStats });
  } catch (error) {
    console.error('Get enrollments error:', error);
    res.status(500).json({ message: 'Server error while fetching enrollments' });
  }
};

export const cancelEnrollment = async (req, res) => {
  try {
    const { id } = req.params;
    const employeeId = req.user.id;

    const { data: enrollment, error: fetchError } = await supabase
      .from('enrollments')
      .select('*')
      .eq('id', id)
      .single();

    if (fetchError || !enrollment) {
      return res.status(404).json({ message: 'Enrollment not found' });
    }

    if (enrollment.employee_id !== employeeId) {
      return res.status(403).json({ message: 'Not authorized to cancel this enrollment' });
    }

    if (enrollment.status === 'CANCELLED') {
      return res.status(400).json({ message: 'Enrollment already cancelled' });
    }

    const { data: updatedEnrollment, error } = await supabase
      .from('enrollments')
      .update({ status: 'CANCELLED' })
      .eq('id', id)
      .select()
      .single();

    if (error) throw error;

    res.json({
      message: 'Enrollment cancelled successfully',
      enrollment: updatedEnrollment
    });
  } catch (error) {
    console.error('Cancel enrollment error:', error);
    res.status(500).json({ message: 'Server error while cancelling enrollment' });
  }
};

export const getTrainingEnrollments = async (req, res) => {
  try {
    const { trainingId } = req.params;
    const trainerId = req.user.id;

    // Verify trainer owns this training
    const { data: training, error: trainingError } = await supabase
      .from('trainings')
      .select('trainer_id')
      .eq('id', trainingId)
      .single();

    if (trainingError || !training) {
      return res.status(404).json({ message: 'Training not found' });
    }

    if (training.trainer_id !== trainerId) {
      return res.status(403).json({ message: 'Not authorized to view these enrollments' });
    }

    const { data: enrollments, error } = await supabase
      .from('enrollments')
      .select(`
        *,
        employee:users!enrollments_employee_id_fkey(id, name, email)
      `)
      .eq('training_id', trainingId)
      .eq('status', 'ENROLLED')
      .order('enrolled_at', { ascending: false });

    if (error) throw error;

    res.json({ enrollments });
  } catch (error) {
    console.error('Get training enrollments error:', error);
    res.status(500).json({ message: 'Server error while fetching enrollments' });
  }
};